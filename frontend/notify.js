// shows a short message at the bottom of the screen instead of a blocking alert()
function showNotice(text) {
    let box = document.getElementById('notice');
    if (!box) {
        box = document.createElement('div');
        box.id = 'notice';
        box.className = 'notice';
        box.setAttribute('role', 'alert');
        document.body.appendChild(box);
    }
    box.innerText = text;
    box.classList.add('visible');
    clearTimeout(showNotice.timer);
    showNotice.timer = setTimeout(() => box.classList.remove('visible'), 5000);
}