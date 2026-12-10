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
document.getElementById('file').click()
      },
      "h5": function (event) {
if(event.target===this)closeLb()
      },
      "h6": function (event) {
closeLb()
      },
      "h7": function (event) {
lbMove(-1)
      },
      "h8": function (event) {
lbMove(1)
      }
    },
    "change": {
      "h4": function (event) {
handleFiles(this.files)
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
