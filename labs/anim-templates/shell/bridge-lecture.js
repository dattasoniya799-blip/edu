/* 讲题白板桥:window.lecture + postMessage(协议见 labs/lecture-board/shared/protocol.md「动画桥」) */
document.body.classList.add('lecture');
window.lecture = {
  do: function (name, params) { window.__shell.do(name, params); },
  unlock: function (params) { window.__shell.unlock(params && params.length ? params : undefined); },
  reset: function () { window.__shell.reset(); }
};
addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.type === 'lecture:do') window.lecture.do(d.name, d.params);
  if (d.type === 'lecture:unlock') window.lecture.unlock(d.params);
  if (d.type === 'lecture:reset') window.lecture.reset();
});
addEventListener('error', function (e) { parent.postMessage({ type: 'lecture:error', message: String(e.message || e) }, '*'); });
addEventListener('load', function () { parent.postMessage({ type: 'lecture:ready' }, '*'); });
