(function () {
    const sidebarHidden = localStorage.getItem('sidebarHidden');

    if (sidebarHidden === 'true') {
        document.documentElement.classList.add('sb-hidden');
    }
})();
