(function () {
  const handlers = {
    "click": {
      "h1": function (event) {
toggleSb()
      },
      "h2": function (event) {
toggleSb()
      },
      "h6": function (event) {
clearDate()
      },
      "h7": function (event) {
try{this.showPicker()}catch(e){}
      }
    },
    "input": {
      "h3": function (event) {
q=this.value; page=1; clearTimeout(this.searchTimer); this.searchTimer=setTimeout(loadOrders,250)
      }
    },
    "change": {
      "h4": function (event) {
stat=this.value; page=1; loadOrders()
      },
      "h5": function (event) {
pay=this.value; page=1; loadOrders()
      },
      "h8": function (event) {
setDate(this.value)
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
