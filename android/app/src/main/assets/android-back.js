// Runs in the page when the phone's Back button is pressed.
// Returns true when the page used it, false when the app should go to the background.
(() => {
  const dialog = [...document.querySelectorAll('dialog:modal')].pop();
  if (dialog) {
    // Same as Escape: the page may refuse to close.
    if (dialog.dispatchEvent(new Event('cancel', { cancelable: true })) && dialog.open) dialog.close();
    return true;
  }
  // From a lesson to all lessons, and from there to the app's start page.
  if (location.pathname.endsWith('/learn.html')) {
    if (location.hash.length > 1) location.replace('#');
    else location.replace('index.html');
    return true;
  }
  if (!location.pathname.endsWith('/exam.html')) return false;
  // From the exam start screen to the app's start page, from a question to the exam start screen.
  // An open exam is saved, so it can be continued there.
  if (document.querySelector('a.home')) location.replace('index.html');
  else location.reload();
  return true;
})();
