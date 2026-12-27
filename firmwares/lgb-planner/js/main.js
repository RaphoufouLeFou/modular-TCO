// Demarrage.

Menubar.start();
View.start();
Rolling.start();
Pointer.start();
Palette.start();
Actionbar.start();
Backend.restore();
App.report = null;

const saved = Files.stored();
const kept = Files.valid(saved);
App.load(kept ? saved : Files.track(DEFAULT_PROJECT));
Tco.start();
if (!Tco.autosave.found) Files.load_panel(DEFAULT_PROJECT.tco);
Pages.start();
