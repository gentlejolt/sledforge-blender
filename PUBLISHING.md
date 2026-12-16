# Publishing on GitHub

1. Sign in to GitHub and create a new public repository named `sledforge-blender`. Leave the README, license and gitignore options unchecked.
2. In Terminal, enter this folder. Run `git init -b main`, then `git add .` and `git status`. Review the staged files to ensure no disc images or extracted game assets are included.
3. Run `git commit -m "Initial SledForge Blender release"`.
4. Copy the repository URL from GitHub. Run `git remote add origin YOUR_REPOSITORY_URL` followed by `git push -u origin main`. Authenticate when GitHub requests it.
5. On GitHub, open **Releases → Draft a new release**. Create a tag such as `v0.2.0`, describe the experimental status and attach `dist/SledForge-Blender.zip`. Publish the release.
6. Verify that the release tag points to the source used to build the ZIP and that both the repository and ZIP contain the GPL license.
