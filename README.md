# Grade Calculator

Track your grades term by term: group courses under terms (like Fall 2026), set up each
course's grade breakdown, enter your scores, and see your percentage, letter grade and GPA,
what you need on the remaining work, and your GPA for each term and overall (weighted by
credits).

The same app runs in two ways. Both use `index.html`, `styles.css` and `app.js`, so a change
there shows up in both.

## Browser version

Double-click `index.html`. Nothing to install. Grades are saved in that browser.

## Desktop app (Windows and macOS)

The desktop app wraps the same page in [Electron](https://www.electronjs.org/).
You need [Node.js](https://nodejs.org/) (LTS) to run or build it.

```
npm install          # once, downloads Electron and the build tools
npm start            # run the desktop app without installing it
npm run dist:win     # build the Windows installer  -> dist/Grade-Calculator-Setup-<version>.exe
npm run dist:mac     # build the macOS app (on a Mac) -> dist/Grade-Calculator-<version>-mac.dmg
```

The macOS build has to be made on a Mac. If you don't have one, put this folder in a GitHub
repository and run the **Build desktop apps** workflow from the Actions tab: it builds both
the Windows installer and the macOS app and attaches them to the run as downloads.

To change the version number shown in the installer, edit `version` in `package.json`.

### First launch on an unsigned app

The apps aren't code-signed (that needs paid certificates from Microsoft/Apple), so the
operating system warns the first time:

- **Windows:** on the "Windows protected your PC" screen, click **More info → Run anyway**.
- **macOS:** open the `.dmg`, drag **Grade Calculator** into Applications, then right-click
  the app and choose **Open**. On recent macOS versions you may instead need
  **System Settings → Privacy & Security → Open Anyway**. If macOS says the app
  "is damaged", run this once in Terminal:

  ```
  xattr -cr "/Applications/Grade Calculator.app"
  ```

### Where your grades are saved

The desktop app keeps its own copy of your data, separate from any browser:

- Windows: `%APPDATA%\Grade Calculator`
- macOS: `~/Library/Application Support/Grade Calculator`

Use **Export** and **Import** to move courses between the browser version, the desktop app,
or another computer.

## Files

| Path | What it is |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The app itself (shared by both versions) |
| `desktop/main.js` | Desktop window, menus and app lifecycle |
| `build/` | App icons (`icon.ico` for Windows, `icon.icns` for macOS) |
| `package.json` | Desktop scripts and installer settings |
| `.github/workflows/build.yml` | Builds both desktop apps on GitHub |
