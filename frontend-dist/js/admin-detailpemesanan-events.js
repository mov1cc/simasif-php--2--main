(function () {
  const handlers = {
    "click": {
      "h1": function (event) {
toggleSb()
      },
      "h2": function (event) {
toggleSb()
      },
      "h3": function (event) {
openJadwal()
      },
      "h4": function (event) {
openWA()
      },
      "h5": function (event) {
go('fotografi')
      }
    }
  };
  for (const [eventType, handlersById] of Object.entries(handlers)) {
    const capture = ['blur', 'focus', 'load', 'error'].includes(eventType);
    document.addEventListener(eventType, function (event) {
      const target = event.target instanceof Element ? event.target.closest('[data-inline-' + eventType + ']') : null;
      if (!target) return;
      const handler = handlersById[target.getAttribute('data-inline-' + eventType)];
      if (typeof handler === 'function' && handler.call(target, event) === false) event.preventDefault();
    }, capture);
  }
})();
