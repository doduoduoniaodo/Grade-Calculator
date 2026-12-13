<p align="center">
  <img src="build/icon.png" width="96" height="96" alt="Grade Calculator icon">
</p>

<h1 align="center">Grade Calculator</h1>

<p align="center">
  Track your grades term by term: see your percentage, letter grade and GPA for every course,<br>
  what you need on the rest of the work, and your GPA for each term and overall.
</p>

<p align="center">
  <a href="https://doduoduoniaodo.github.io/Grade-Calculator/"><b>Open in your browser</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/doduoduoniaodo/Grade-Calculator/releases/latest"><b>Download for Windows and macOS</b></a>
</p>

![A course in Grade Calculator: current grade, possible final range, what's needed on the remaining work, and the grade breakdown](docs/screenshots/course.png)

## Features

- **Terms and courses.** Group courses under terms (Fall 2026, Winter 2027, …). Each term shows its own GPA and average, and you can collapse, reorder or rename terms and move courses between them.
- **Grade breakdowns.** Give each course weighted categories (Homework 20%, Midterm 30%, Final 50%, …) and enter scores as points, like 18 out of 20, or as percentages. Within a category, assignments can count by their points or all count equally, and you can count only the best few (like best 12 of 14).
- **Percentage, letter and GPA together.** Every course shows its current percentage, letter grade and grade points side by side.
- **"What do I need?"** Set a target and see the average you need on the remaining work, plus your lowest and highest possible final grade.
- **Term and overall GPA,** weighted by each course's credits.
- **Customizable grading scale.** It starts with the scale below. Change the default for all your courses in **Settings**, or give any course its own.
- **Saved automatically,** with Export and Import for backups or moving to another computer.
- **Private and offline.** No account, and nothing is sent anywhere.
- **Light and dark mode,** following your system setting, and it works on narrow screens too.

![A term overview: term GPA, average, credits and a table of its courses](docs/screenshots/term.png)

## Download

Get the latest version from the **[Releases page](https://github.com/doduoduoniaodo/Grade-Calculator/releases/latest)**:

| System | File |
| --- | --- |
| Windows 10 or 11 | `Grade-Calculator-Setup-<version>.exe`, an installer that adds Start menu and desktop shortcuts |
| macOS (Apple Silicon and Intel) | `Grade-Calculator-<version>-mac.dmg`. Open it and drag **Grade Calculator** into **Applications** |

To update, install the new version over the old one. Your grades are kept.

### Opening it the first time

The app isn't code-signed, since that needs paid certificates from Microsoft and Apple. Your computer will warn you once:

**Windows.** On the *"Windows protected your PC"* screen, click **More info → Run anyway**.

**macOS.** You'll see *"Grade Calculator" Not Opened*. Click **Done** (not *Move to Trash*), then:

1. Open **System Settings → Privacy & Security** and scroll down to **Security**.
2. Next to *"Grade Calculator" was blocked to protect your Mac*, click **Open Anyway**, then confirm with your password or Touch ID.

The **Open Anyway** button only appears for about an hour after you try to open the app. If it isn't there, quit System Settings (⌘Q), try opening the app again, then go back.

Or use Terminal instead. This works on any macOS version:

```sh
xattr -dr com.apple.quarantine "/Applications/Grade Calculator.app"
```

## Use it in a browser

Open **[doduoduoniaodo.github.io/Grade-Calculator](https://doduoduoniaodo.github.io/Grade-Calculator/)**. There's nothing to download or install, and it works in any modern browser on a computer or phone. Your grades are saved in that browser on that device and are never sent anywhere.

To use it without an internet connection, download this repository (**Code → Download ZIP**) or clone it, then open `index.html`.

## How to use it

1. **Add a term.** Click **+ Term** and name it, for example *Fall 2026*.
2. **Add its courses.** Click **+ Add course** under the term, name the course, and set its **Credits** (0.5 by default).
3. **Set up the grade breakdown.** Click **+ Add category** for each part of the grade and enter its weight. A label shows whether the weights add up to 100%.
4. **Enter your scores.** Click **+ Add assignment**, then fill in **Score** and **Out of**. To enter a percentage, leave *Out of* at 100. Press **Enter** to jump to the next row.
5. **Leave the score blank** for work you haven't got back yet. It then counts as remaining work.
6. **Set a target** under **What do I need?** to see the average you need on the remaining work.

More tips:

- Click a term's name to see its summary, or the arrow beside it to collapse it.
- To move a course to another term, use the **Term** menu at the top of the course page.
- By default, a 27-point assignment counts less than a 100-point one in the same category. To make every assignment in a category count the same, tick **Count each assignment equally** at the bottom of the category. For example, 4 assignments in a 12% category are then worth 3% each.
- If only your best scores count (for example "best 12 of 14 quizzes"), enter 12 in **Count best** at the bottom of the category. The lowest scores are dropped and shown crossed out. Leave it blank to count every assignment.
- For extra credit, enter a score with *Out of* set to 0. The points are added without raising the total. This only works when **Count each assignment equally** is off.
- To leave a course out of your GPA (for example, pass/fail), set its credits to 0.
- Use **Export** to save a backup file, and **Import** to load it into the browser version, the desktop app or another computer.

## How grades are calculated

- **Category average:** points earned ÷ points possible, counting only assignments that have a score, so each assignment counts in proportion to its points. With **Count each assignment equally** on, it's the plain average of each assignment's percentage instead, so every assignment counts the same.
- **Count best:** only that many of the category's highest-percentage scores count, and the rest are dropped. Extra-credit scores are never dropped. Until more than that many are graded, every graded score counts.
- **Current grade:** the category averages weighted by their weights. Only categories with at least one score count, so it reflects the graded work so far.
- **Where you could finish:** your final grade if you score 0% (lowest) or 100% (highest) on everything that's left.
- **What do I need?:** the average you need on all remaining work to reach your target, assuming you score the same on each remaining assignment. Remaining work means blank scores plus categories with no assignments yet. In a **Count best** category, the app accounts for future scores replacing low ones that would otherwise be dropped.
- **Letter and GPA:** a grade at or above a letter's starting percentage gets that letter. Nothing is rounded first, so 89.6% is an A.
- **Term and overall GPA:** the average of each course's grade points, weighted by credits. The average percentage is weighted the same way. Courses with no grades yet, or 0 credits, aren't counted.

### Default grading scale

| Letter | Percentage | Grade points |
| --- | --- | --- |
| A+ | 90–100% | 4.0 |
| A | 85–89% | 4.0 |
| A− | 80–84% | 3.7 |
| B+ | 77–79% | 3.3 |
| B | 73–76% | 3.0 |
| B− | 70–72% | 2.7 |
| C+ | 67–69% | 2.3 |
| C | 63–66% | 2.0 |
| C− | 60–62% | 1.7 |
| D+ | 57–59% | 1.3 |
| D | 53–56% | 1.0 |
| D− | 50–52% | 0.7 |
| F | 0–49% | 0.0 |

If your school uses a different scale, you can change it in two places:

- **For all your courses:** open **Settings** (top right) and edit the **Default grading scale**. Every course that uses the default updates right away. **Reset to built-in scale** brings back the scale above.
- **For one course:** open **Grading scale** at the bottom of the course page and tick **Use a custom scale for this course**. Untick it to switch back to your default.

The app checks a scale as you edit it, and only saves it once it makes sense. Until then, grades keep using the scale as it was, and any problems are highlighted and listed. A scale makes sense when:

- every letter has a name and is listed only once;
- each letter starts at a lower percentage than the letter above it, and the last letter starts at 0%;
- grade points never go up as you go down the list (equal is fine, like A+ and A both at 4.0), aren't negative, and are filled in for every letter or left blank for all.

Other number fields are checked too: scores, "Out of" values and credits can't be negative, and weights and targets must be between 0 and 100%. A value that breaks these rules turns red and is ignored in calculations until it's fixed.

## Where your grades are saved

Everything stays on your computer:

| Version | Location |
| --- | --- |
| Website | That browser's local storage, on that device |
| Downloaded `index.html` | That browser's local storage, kept apart from the website's |
| Windows app | `%APPDATA%\Grade Calculator` |
| macOS app | `~/Library/Application Support/Grade Calculator` |

Each version keeps its own copy. Use **Export** and **Import** to move your data between them.

## Development

The app is plain HTML, CSS and JavaScript with no frameworks or build step. The desktop version wraps the same three files in [Electron](https://www.electronjs.org/), so any change shows up in both.

The web version is published with GitHub Pages from the root of the `master` branch (**Settings → Pages**). Every push to `master` updates the site within a couple of minutes.

You need [Node.js](https://nodejs.org/) (LTS) for the desktop app:

```sh
npm install        # once: downloads Electron and the build tools
npm start          # run the desktop app
npm run dist:win   # build the Windows installer -> dist/
npm run dist:mac   # build the macOS .dmg -> dist/ (must run on a Mac)
```

| Path | What it is |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The app itself, shared by the browser and desktop versions |
| `desktop/main.js` | Desktop window, menus and app lifecycle |
| `build/` | App icons (`icon.ico` for Windows, `icon.icns` for macOS) |
| `docs/screenshots/` | Images used in this README |
| `package.json` | Version number, desktop scripts and installer settings |
| `.github/workflows/build.yml` | Builds the Windows and macOS apps on GitHub |

### Releasing a new version

1. Commit your changes, then bump the version. This updates `package.json`, commits and tags in one step:
   ```sh
   npm version minor   # or: patch (1.1.0 -> 1.1.1), major (1.1.0 -> 2.0.0)
   git push --follow-tags
   ```
2. Pushing the tag starts the **Build desktop apps** workflow (see the **Actions** tab). When it finishes, download both artifacts from the run and unzip them.
3. On the **Releases** page, click **Draft a new release**, choose the new tag, attach the `.exe` and `.dmg`, and click **Publish release**.
