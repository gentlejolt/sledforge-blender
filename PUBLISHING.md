# Publishing a release

1. Set the version in `bl_info` in `sledforge/__init__.py`, then run `python3 compiler/build.py`.
2. Run every check in `AGENTS.md` against the new ZIP, with `ALL_SLOTS=1` for `tests/full.py`.
3. Run `git status` and look over what is to be committed. There must be no disc images, `.blend` files, BIOS, saved states or extracted game files.
4. Commit and push. For the first push, create an empty public repository on GitHub without a README, license or gitignore. Copy its URL, then run `git remote add origin YOUR_REPOSITORY_URL` and `git push -u origin main`.
5. On GitHub open **Releases → Draft a new release**. Create a tag that matches the version, such as `v0.6.6.1`, on the commit that contains the ZIP. Attach `dist/SledForge-Blender.zip`, say what changed and that the add-on is experimental.
6. Download the ZIP from the release page and install it in Blender as a last check.

Every commit carries its author's name and email address. To keep an address private, choose another with `git config user.email` before you commit. Earlier commits keep the old one.
