#!/usr/bin/env bash
# =============================================================================
# 鲸云AI教育平台 · PostgreSQL 备份脚本(D3)
# 在 postgres 容器内执行 pg_dump(custom 格式,自带压缩),落到宿主 BACKUP_DIR,
# 并清理超过 KEEP_DAYS 天的旧备份。
#
# 用法(在仓库根执行):
#   bash deploy/backup.sh
# 可用环境变量覆盖(默认值与 docker-compose.prod.yml / .env.prod.example 对齐):
#   COMPOSE_FILE_PATH=deploy/docker-compose.prod.yml
#   ENV_FILE=deploy/.env.prod
#   PROJECT=jingyun-prod          # compose 项目名(-p);本机验证栈传 jingyun-prod-test
#   BACKUP_DIR=deploy/backups
#   KEEP_DAYS=14                 # 保留天数
#   BACKUP_STORAGE=0             # 置 1 时一并把命名卷 <PROJECT>_serverstorage 打包为 .tgz
#
# crontab 示例(每天 02:30,root 或 docker 组用户;写绝对路径):
#   30 2 * * * cd /opt/jingyun && bash deploy/backup.sh >> /var/log/jingyun-backup.log 2>&1
#
# 恢复步骤见 deploy/部署手册.md「备份与恢复」。
# =============================================================================
set -euo pipefail

COMPOSE_FILE_PATH="${COMPOSE_FILE_PATH:-deploy/docker-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-deploy/.env.prod}"
PROJECT="${PROJECT:-jingyun-prod}"
BACKUP_DIR="${BACKUP_DIR:-deploy/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
BACKUP_STORAGE="${BACKUP_STORAGE:-0}"

# 库名/用户与 .env.prod 对齐(未设置则用默认 jingyun)
DB_USER="$(grep -E '^POSTGRES_USER=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"
DB_NAME="$(grep -E '^POSTGRES_DB=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"
DB_USER="${DB_USER:-jingyun}"
DB_NAME="${DB_NAME:-jingyun}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="$BACKUP_DIR/jingyun-$STAMP.dump"
TMP_OUT="$OUT.tmp"
rm -f "$TMP_OUT"

echo "[backup] pg_dump $DB_NAME (project=$PROJECT) -> $OUT"
if ! docker compose -p "$PROJECT" -f "$COMPOSE_FILE_PATH" --env-file "$ENV_FILE" \
  exec -T postgres pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$TMP_OUT"; then
  echo "[backup] 失败:pg_dump 退出非 0,已清理临时文件 $TMP_OUT"
  rm -f "$TMP_OUT"
  exit 1
fi

# 空文件视为失败(避免静默产出坏备份);校验通过后再原子 mv 为正式备份文件
if [ ! -s "$TMP_OUT" ]; then
  echo "[backup] 失败:产出为空 $TMP_OUT"
  rm -f "$TMP_OUT"
  exit 1
fi
mv "$TMP_OUT" "$OUT"
echo "[backup] 完成:$(du -h "$OUT" | cut -f1) $OUT"

if [ "$BACKUP_STORAGE" = "1" ]; then
  STORAGE_VOL="${PROJECT}_serverstorage"
  STORAGE_OUT="$BACKUP_DIR/storage-$STAMP.tgz"
  STORAGE_TMP="$STORAGE_OUT.tmp"
  rm -f "$STORAGE_TMP"
  echo "[backup] 备份上传存储卷 $STORAGE_VOL -> $STORAGE_OUT"
  if ! docker run --rm \
    -v "${STORAGE_VOL}:/data:ro" \
    -v "$(cd "$BACKUP_DIR" && pwd):/out" \
    alpine tar czf "/out/$(basename "$STORAGE_TMP")" -C /data .; then
    echo "[backup] 失败:存储卷打包退出非 0,已清理 $STORAGE_TMP"
    rm -f "$STORAGE_TMP"
    exit 1
  fi
  if [ ! -s "$STORAGE_TMP" ]; then
    echo "[backup] 失败:存储包为空 $STORAGE_TMP"
    rm -f "$STORAGE_TMP"
    exit 1
  fi
  mv "$STORAGE_TMP" "$STORAGE_OUT"
  echo "[backup] 存储卷完成:$(du -h "$STORAGE_OUT" | cut -f1) $STORAGE_OUT"
  find "$BACKUP_DIR" -name 'storage-*.tgz' -type f -mtime +"$KEEP_DAYS" -print -delete | sed 's/^/[backup] 清理过期存储包:/' || true
fi

# 清理过期备份与残留临时文件
find "$BACKUP_DIR" -name 'jingyun-*.dump.tmp' -type f -mtime +1 -delete || true
find "$BACKUP_DIR" -name 'jingyun-*.dump' -type f -mtime +"$KEEP_DAYS" -print -delete | sed 's/^/[backup] 清理过期:/' || true
echo "[backup] 当前保留:$(ls "$BACKUP_DIR" | grep -c '\.dump$' || true) 份数据库备份"
