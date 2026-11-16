# Before going public

A checklist for the repository owner. **Nothing here has been run for you, and nothing here is run by the coding assistant.** Commands are marked *(you run this)*. Several of them **rewrite git history**, which changes every commit id: do them on a fresh copy first, keep a backup, and do them before the repository is public (or before you share it with anyone).

Two facts from earlier phases that shape this list (they are in `docs/learning-log.md`):
- The Phase 1 history scan found a Django `SECRET_KEY`, a database password and a Supabase `anon` key in an old commit (`fd8b297`), and **`origin/main` already contained that commit**. You confirmed Supabase and Django are unused. The scan covered what it covered: run it again (step 1) rather than rely on a memory of it.
- 74 of the commits carry a personal Gmail address as the author (step 3).

## 0. Fill in the license name

`LICENSE` says `Copyright (c) 2026 <YOUR FULL NAME>`. Replace the placeholder with the name you want in the copyright line. The assistant did not guess a name.

## 1. Remove old credentials from the history, then rotate them

Order matters, and the safe assumption is that anything that was ever pushed is already compromised: **rotate the credentials whether or not you clean the history.** Cleaning the history stops new readers from finding them; it does not un-leak them.

1. *(you run this)* Scan the whole history for secrets before deciding what to do. With a tool such as `gitleaks` (install it from its releases page first):
   ```bash
   gitleaks detect --source . --log-opts="--all" --redact
   ```
   Or by hand for the values you already know about (this prints the commits that ever touched a file or contained a string):
   ```bash
   git log --all --oneline -S"SECRET_KEY"
   git log --all --oneline -S"eyJ"
   git log --all --oneline -- "*.env" "**/.env"
   ```
2. *(you run this)* Rotate: Django `SECRET_KEY` (unused, so just delete it), any database password, and the Supabase keys (delete the project if it is unused). Do this in the providers' dashboards.
3. Clean the history. Two options:
   - **A. Recreate the history (simplest, loses all commit history).** *(you run this)* — **this destroys the history**; the old repository stays in your backup:
     ```bash
     cp -r Rozgar Rozgar-backup        # a backup first
     cd Rozgar
     rm -rf .git
     git init -b main
     git add .
     git status                          # check that no .env file or secret is staged
     git commit -m "Initial commit"
     ```
     You lose the per-task commits that show how the project grew.
   - **B. Rewrite the history with `git filter-repo` (keeps the commits).** *(you run this)* — **this rewrites every commit id.** Work on a fresh clone, because `git filter-repo` refuses to run on a repository that is not a fresh clone:
     ```bash
     pip install git-filter-repo
     git clone <your-repo-url> rozgar-clean && cd rozgar-clean
     # replacements.txt: one line per secret, in the form  the-secret-value==>REMOVED
     git filter-repo --replace-text replacements.txt
     # or remove a whole file from every commit:
     git filter-repo --path path/to/file --invert-paths
     ```
     Then run the scan from step 1 again on the result. Do not commit `replacements.txt`: it contains the secrets.
4. If the repository was ever pushed, the old commits can still exist on GitHub (in forks, in cached views, and by commit id) after a force-push. That is another reason to rotate. To replace the remote, create a **new empty repository** and push the cleaned copy there, or force-push over the old one *(you run this: it overwrites the remote history)*:
   ```bash
   git push --force origin main
   ```

## 2. Confirm no environment file is tracked

*(you run this)*
```bash
git ls-files | grep -i env
```
Only `.env.example` files (and source or test files that merely have "env" in their name) should appear. If a real `.env` is listed, remove it from tracking with `git rm --cached <file>` and treat what it held as leaked (step 1). Also check the ignore rules work:
```bash
git check-ignore -v backend/.env frontend/.env     # both should print a matching rule from .gitignore
```

## 3. Decide the author email

Your commits currently show the email address of your personal account. GitHub gives each account a private no-reply address of the form `<id>+<username>@users.noreply.github.com` (find it in GitHub → Settings → Emails, and tick "Keep my email addresses private").

- To use it for **future** commits *(you run this)*:
  ```bash
  git config user.email "<id>+<username>@users.noreply.github.com"
  ```
- To also stop GitHub from accepting pushes that expose your private email: Settings → Emails → "Block command line pushes that expose my email".
- To **rewrite the author of existing commits** *(you run this; it rewrites history, like step 1B)*: create a `mailmap.txt` with a line `New Name <new-noreply-address> <old-address>` and run:
  ```bash
  git filter-repo --mailmap mailmap.txt
  ```
  Skip this if you do not mind the old address being visible in the history.

## 4. Check the screenshots and the demo GIF

Open `docs/demo.gif` and every screenshot at full size, frame by frame for the GIF. Look for: your name or email in a browser profile or tab, bookmarks, other tabs, the URL bar, an account menu, notification pop-ups, file paths, and any real data typed into a form. Use fake data only. Re-record if in doubt. Check the image metadata too (some screenshots carry a username or a machine name):
```bash
exiftool docs/*.png docs/*.gif     # needs exiftool; remove metadata with: exiftool -all= <file>
```

## 5. Check the text for anything personal

*(you run this)* — a search of the tracked files for strings that identify you or your machine (replace the words with your own name, username, machine name and folder names):
```bash
git grep -n -i -E "your-first-name|your-username|C:\\\\Users|/home/|OneDrive|your-machine-name"
git grep -n -E "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}"      # email addresses in the files
```
The assistant ran a search for a few such strings in the tracked files on 2026-11-16 and found none, but it does not know your machine name or every name you use. `docs/metrics.md` names the processor and operating system the measurements ran on; decide whether you are happy with that.

## 6. Turn on GitHub's secret protection (if offered for your repository)

In the repository: Settings → Code security (the exact names change, so look for these two):
- **Secret scanning**, and
- **Push protection** (blocks a push that contains a recognised secret).

Both are available for public repositories at no cost; for a private repository they may need a paid plan. The assistant has not checked the current terms.

## 7. Protect `main` so CI must pass

Settings → Branches → add a rule for `main` (or Settings → Rules → Rulesets): require a pull request before merging, and require the status checks to pass. The three checks come from `.github/workflows/ci.yml` and appear in the list only after the workflow has run once: **Backend tests and coverage**, **Frontend tests and build**, **Backend tests that need a real Redis**. Optionally also require branches to be up to date and block force pushes.

## 8. Describe the repository

*(you run this)* with the GitHub CLI (`gh`), or set the same in the repository's About box:
```bash
gh repo edit --description "A MERN job board for laborers and contractors: search, caching, rate limits, captcha, tests and CI." \
  --add-topic mern --add-topic express --add-topic mongodb --add-topic react --add-topic redis --add-topic portfolio
```

## 9. After the first push

- Check that the three CI jobs pass (the workflow has never run: see `docs/design/decisions/037-ci-pipeline-design.md`).
- Fill in the badge placeholders `<OWNER>/<REPO>` in the README comment, and remove the comment markers.
- Then continue with Part B of the deployment (`docs/deployment.md`).
