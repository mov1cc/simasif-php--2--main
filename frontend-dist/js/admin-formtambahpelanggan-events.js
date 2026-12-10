(function () {
  const handlers = {
    "click": {
      "h1": function (event) {
toggleSb()
      },
      "h2": function (event) {
toggleSb()
      },
      "h9": function (event) {
submitForm()
      }
    },
    "input": {
      "h3": function (event) {
liveCheck('nama')
      },
      "h6": function (event) {
liveCheck('nomor')
      }
    },
    "blur": {
      "h4": function (event) {
blurCheck('nama')
      },
      "h7": function (event) {
blurCheck('nomor')
      }
    },
    "keydown": {
      "h5": function (event) {
if(event.key==='Enter')submitForm()
      },
      "h8": function (event) {
if(event.key==='Enter')submitForm()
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
