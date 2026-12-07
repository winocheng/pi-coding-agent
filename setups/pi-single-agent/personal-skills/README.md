# Personal Skills (Moved to Repository Root)

> **2026-12-07 refactor:** Personal-scope skills are now decoupled from individual setups and
> live at the repository root in [`../../../personal-skills/`](../../../personal-skills/README.md)
> so both `pi-single-agent` and `herdr-multiplexer` can assemble them without depending on an
> archived setup folder.

To update existing symlinks on the `pi-single-agent` machine to point to the new root location,
run from the repository root:

```bash
./personal-skills/install-skills.sh pi-single-agent --clean
```

This folder remains as a stub so historical links in the archived
[`CONFIGURATION_GUIDE.md`](../CONFIGURATION_GUIDE.md) stay valid.
