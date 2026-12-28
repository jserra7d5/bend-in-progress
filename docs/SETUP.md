# Setting up a new person (for the owner)

About ten minutes, once. After this they only need to talk to Claude.

1. **GitHub:** they make an account; add them under Settings > Collaborators with write access, and have them accept the emailed invite.
2. **Claude:** they sign in at [claude.ai/code](https://claude.ai/code) with a plan that includes Claude Code, connect GitHub when asked, and pick `bend-in-progress`.
3. **Environment:** open the environment's settings, choose **Network access**, keep **Limited** with **Allow package managers** checked, and add these under **Allowed domains**:

   ```
   *.arcgis.com
   *.vercel.app
   tiles.openfreemap.org
   tile.openstreetmap.org
   bendoregon.gov
   *.bendparksandrec.org
   tripcheck.com
   cdn.playwright.dev
   ```

4. **Mode:** choose **Auto** beside the message box, so they aren't asked to approve commands.
5. **Try it together:** ask for something small, such as "make the title a bit bigger", open the preview link it gives, then say "undo that".

On their own computer instead: install Claude Code, Node 22 and `gh`, run `gh auth login`, clone the repository, and set `"permissions": { "defaultMode": "auto" }` in `~/.claude/settings.json`. A project's own settings can't turn that on.

If you are technical, say so in a `CLAUDE.local.md` here (it isn't committed), or in your own `~/.claude/CLAUDE.md`. Otherwise Claude will treat you as if you aren't.

Things Claude can't decide arrive as GitHub issues labelled `needs-owner`.
