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
shift(-1)
      },
      "h4": function (event) {
shift(1)
      },
      "h5": function (event) {
toggleMonthPop(event)
      },
      "h6": function (event) {
goToday()
      },
      "h7": function (event) {
try{this.showPicker()}catch(e){}
      }
    },
    "change": {
      "h8": function (event) {
jumpTo(this.value)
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
