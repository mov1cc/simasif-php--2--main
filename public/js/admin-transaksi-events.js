(function () {
  const handlers = {
    "click": {
      "h1": function (event) {
toggleSb()
      },
      "h2": function (event) {
toggleSb()
      },
      "h7": function (event) {
closeModal('rejectModal')
      },
      "h8": function (event) {
confirmReject()
      },
      "h9": function (event) {
if(event.target===this)closeModal('proofModal')
      },
      "h10": function (event) {
closeModal('proofModal')
      }
    },
    "input": {
      "h3": function (event) {
q=this.value; page=1; clearTimeout(this.searchTimer); this.searchTimer=setTimeout(loadTrx,250)
      },
      "h6": function (event) {
liveAlasan()
      }
    },
    "change": {
      "h4": function (event) {
fStatus=this.value; page=1; loadTrx()
      },
      "h5": function (event) {
fMetode=this.value; page=1; loadTrx()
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
