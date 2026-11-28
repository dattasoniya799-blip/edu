#!/usr/bin/env bash
# =============================================================================
# 鲸云AI教育平台 · 一键生产部署(在服务器上直接运行,供 Workbench / 云助手使用)
# 适用场景:客户端 SSH 被边缘封锁,改由服务器自身拉取代码并部署。
#
# 用法(在服务器 /opt/jingyun 仓库根执行,机密项用环境变量传入,勿写进公开仓库,勿重定向到 /tmp):
#   PUBLIC_IP='<服务器公网IP或域名>' LLM_API_KEY='sk-xxx' \
#   ORG_NAME='某某教育' ADMIN_NAME='王校长' ADMIN_PHONE='139xxxxxxxx' \
#     bash deploy/cloud-deploy.sh
#
# POSTGRES_PASSWORD / JWT_SECRET 由脚本自动生成强随机值,写入 deploy/.env.prod(gitignore,chmod 600)。
# 幂等:可重复执行;.env.prod 已存在则复用,init:prod 已建过则跳过。
# =============================================================================
set -eo pipefail
umask 077

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_DIR"

# 安全红线:禁止把标准输出重定向到全局可读的 /tmp(防自动生成的管理员密码落入 /tmp)
if [ -e "/proc/$$/fd/1" ]; then
  STDOUT_TARGET="$(readlink "/proc/$$/fd/1" 2>/dev/null || true)"
  case "$STDOUT_TARGET" in
    /tmp/*|/var/tmp/*)
      chmod 600 "$STDOUT_TARGET" 2>/dev/null || true
      echo "!! 警告:检测到日志重定向至 $STDOUT_TARGET,已强制收紧权限为 600;请改用 /root/jingyun-deploy.log!" >&2
      ;;
  esac
fi

PUBLIC_IP="${PUBLIC_IP:-}"
if [ -z "$PUBLIC_IP" ] && [ -f "deploy/.env.prod" ]; then
  PUBLIC_IP="$(grep -E '^UPLOAD_PUBLIC_BASE=' deploy/.env.prod | head -1 | sed -E 's#^UPLOAD_PUBLIC_BASE=https?://##; s#/.*$##' || true)"
fi
if [ -z "$PUBLIC_IP" ]; then
  # 尝试从云厂商实例元数据自动探测公网 IP(阿里云 100.100.100.200 / 通用 AWS 风格 169.254.169.254)
  PUBLIC_IP="$(
    curl -fsS --max-time 2 http://100.100.100.200/latest/meta-data/eipv4 2>/dev/null \
    || curl -fsS --max-time 2 http://100.100.100.200/latest/meta-data/public-ipv4 2>/dev/null \
    || curl -fsS --max-time 2 http://169.254.169.254/latest/meta-data/public-ipv4 2>/dev/null \
    || true
  )"
fi
if [ -z "$PUBLIC_IP" ]; then
  echo "!! 错误:未传入 PUBLIC_IP 且无法自动探测服务器公网 IP。" >&2
  echo "   请显式指定服务器 IP(或含非 80 端口的 host:port),例:PUBLIC_IP='x.x.x.x' bash deploy/cloud-deploy.sh" >&2
  exit 1
fi

COMPOSE="docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.prod"

log() { echo; echo "=== $* ==="; }

log "[1/5] 安装 Docker + Compose 插件 + git"
if ! command -v docker >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y docker.io docker-compose-v2 git || apt-get install -y docker.io docker-compose git
fi
systemctl enable --now docker

# 国内服务器连不上 Docker Hub(registry-1.docker.io i/o timeout),配镜像加速(幂等)
if [ ! -f /etc/docker/daemon.json ] || ! grep -q registry-mirrors /etc/docker/daemon.json 2>/dev/null; then
  mkdir -p /etc/docker
  printf '%s\n' '{"registry-mirrors":["https://docker.m.daocloud.io","https://docker.1ms.run","https://hub-mirror.c.163.com","https://mirror.baidubce.com"]}' > /etc/docker/daemon.json
  chmod 644 /etc/docker/daemon.json
  systemctl restart docker
  sleep 3
  echo "已配置 Docker 国内镜像加速(daocloud/1ms/163/baidu)"
fi
docker version >/dev/null || { echo "!! Docker 未就绪,终止"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "!! docker compose 插件缺失,终止"; exit 1; }
echo "Docker: $(docker --version)"

log "[2/5] 生成 deploy/.env.prod"
ENVFILE="deploy/.env.prod"
if [ ! -f "$ENVFILE" ]; then
  PG_PW="$(openssl rand -hex 16)"
  JWT="$(openssl rand -base64 48 | tr -d '\n')"
  cat > "$ENVFILE" <<EOF
NODE_ENV=production
POSTGRES_USER=jingyun
POSTGRES_DB=jingyun
POSTGRES_PASSWORD=${PG_PW}
DATABASE_URL=postgresql://jingyun:${PG_PW}@postgres:5432/jingyun
REDIS_URL=redis://redis:6379
PORT=3000
JWT_SECRET=${JWT}
CORS_ORIGINS=http://${PUBLIC_IP}
UPLOAD_PUBLIC_BASE=http://${PUBLIC_IP}
STORAGE_DRIVER=local
UPLOAD_ROOT=/app/storage
LLM_API_KEY=${LLM_API_KEY:-}
LLM_BASE_URL=${LLM_BASE_URL:-https://api.deepseek.com}
LLM_MODEL=${LLM_MODEL:-deepseek-chat}
AI_COMPANION_USE_LLM=false
AI_DIAGNOSIS_USE_LLM=false
EOF
  chmod 600 "$ENVFILE"
  echo "已生成 $ENVFILE(POSTGRES_PASSWORD/JWT_SECRET 已随机生成)"
else
  echo "$ENVFILE 已存在,复用(不覆盖)"
fi

log "[3/5] 构建并启动镜像(首次约 5-10 分钟)"
$COMPOSE build || { echo "!! 构建失败,查看上方日志"; exit 1; }
$COMPOSE up -d || { echo "!! 启动失败"; exit 1; }
echo "等待服务健康(最多 90 秒)..."
HEALTHY=0
for i in $(seq 1 18); do
  sleep 5
  if curl -fs http://localhost/healthz >/dev/null 2>&1; then
    echo "healthz 通过(第 ${i} 次探测)"
    HEALTHY=1
    break
  fi
done
if [ "$HEALTHY" -ne 1 ]; then
  echo "!! 警告:90 秒内 /healthz 未就绪,请检查 docker compose logs server" >&2
fi

log "[4/5] 初始化真实机构 + 管理员"
if [ -z "${ADMIN_PHONE:-}" ]; then
  echo "!! 未传 ADMIN_PHONE,跳过初始化(可稍后手动运行 init:prod)"
else
  ADMIN_CRED_FILE="${HOME:-/root}/.jingyun-init-admin.secret"
  INIT_ARGS=(
    --org-name "${ORG_NAME:-鲸云教育}"
    --admin-name "${ADMIN_NAME:-管理员}"
    --admin-phone "${ADMIN_PHONE}"
  )
  if [ -n "${ADMIN_PASSWORD:-}" ]; then
    INIT_ARGS+=(--admin-password "${ADMIN_PASSWORD}")
  fi
  if INIT_OUT="$($COMPOSE exec -T server npm run init:prod -- "${INIT_ARGS[@]}" 2>&1)"; then
    if [ -t 1 ]; then
      printf '%s\n' "$INIT_OUT"
    else
      # 非交互后台运行时把含明文初始密码的输出落入 0600 私有文件,绝不落入 /tmp 或普通日志
      (umask 077 && printf '%s\n' "$INIT_OUT" > "$ADMIN_CRED_FILE")
      chmod 600 "$ADMIN_CRED_FILE"
      echo "管理员初始化完成;初始凭据已写入受限文件 $ADMIN_CRED_FILE (mode 600),请查看保存后立即 rm -f 删除!"
    fi
  else
    echo "(init:prod 返回非0:多为已初始化过的防呆,属正常)"
  fi
fi

log "[5/5] 冒烟检查"
sleep 3
echo "-- healthz(应含 db:true redis:true)--"
curl -s http://localhost/healthz || true; echo
echo "-- 三端(单端口路径分端,应 200)--"
echo "学生端 /         : $(curl -s -o /dev/null -w '%{http_code}' http://localhost/ || true)"
echo "管理端 /admin/   : $(curl -s -o /dev/null -w '%{http_code}' http://localhost/admin/ || true)"
echo "教师端 /teacher/ : $(curl -s -o /dev/null -w '%{http_code}' http://localhost/teacher/ || true)"
echo "-- WebSocket 升级(应 101)--"
curl -s -o /dev/null -w '%{http_code}' "http://localhost/socket.io/?EIO=4&transport=websocket" \
  -H "Connection: Upgrade" -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" || true; echo " (socket.io)"
echo "-- 容器状态 --"
$COMPOSE ps

log "部署完成"
echo "访问(在你自己的浏览器):"
echo "  学生端 http://${PUBLIC_IP}/"
echo "  管理端 http://${PUBLIC_IP}/admin/"
echo "  教师端 http://${PUBLIC_IP}/teacher/"
echo "管理员凭据见上方 [4/5] 输出或 ${HOME:-/root}/.jingyun-init-admin.secret(保存后请立即删除该文件)。"
