// Error display and a fallback for old web views; loaded before the other scripts
window.onerror = function (message, source, line) {
  var box = document.getElementById('error');
  box.textContent = 'Error: ' + message + ' (' + String(source).split('/').pop() + ':' + line + ')';
};
if (!Element.prototype.replaceChildren) {
  Element.prototype.replaceChildren = function () {
    this.textContent = '';
    this.append.apply(this, arguments);
  };
}
