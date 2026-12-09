# Release Process

Tuyere uses [Keep a Changelog](https://keepachangelog.com/) format and [Semantic Versioning](https://semver.org/).

## Steps

1. **Update `CHANGELOG.md`** — move entries from `[Unreleased]` to a new version section with today's date.

2. **Commit the changelog**:
   ```bash
   git add CHANGELOG.md
   git commit -m "release: v0.2.0"
   ```

3. **Tag and push**:
   ```bash
   git tag v0.2.0
   git push origin main v0.2.0
   ```

4. **GitHub Actions takes over** — the `release.yml` workflow:
   - Extracts the version's section from `CHANGELOG.md`
   - Creates a GitHub Release with the extracted notes
   - The existing `publish.yml` workflow builds and pushes the Docker image

## Changelog Format

```markdown
## [Unreleased]

### Added
- New feature description

## [0.1.0] - 2026-12-09
...
```

Each version section uses `### Added`, `### Changed`, `### Fixed`, `### Removed` sub-headings as needed.

## Version Scheme

- **Patch** (0.1.1): bug fixes, doc corrections
- **Minor** (0.2.0): new features, non-breaking changes
- **Major** (1.0.0): breaking API or config changes
