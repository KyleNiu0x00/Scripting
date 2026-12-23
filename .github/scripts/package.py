"""Package every script registered in scripting-repo.json into a .scripting archive.

Follows the Scripting publishing contract: stable slugs from
scripting-repo.json, each script directory packaged as-is (preview images at
the script root excluded), reproducible zip output.
"""
import json
import re
import sys
import unicodedata
from hashlib import sha256
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

SLUG_RE = re.compile(r'[a-z0-9]+(?:-[a-z0-9]+)*')
TAG_RE = re.compile(r'[a-z0-9-]{1,24}')
PREVIEW_FILES = {'preview.png', 'preview.jpg', 'preview.jpeg'}
MAX_SCRIPT_BYTES = 20 * 1024 * 1024
MARKER = '<!-- KyleNiu0x00/Scripting:release.yml:v1 -->'


def unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError('Duplicate key in JSON')
    return result


def load_manifest(root):
    manifest = json.loads((root / 'scripting-repo.json').read_bytes(), object_pairs_hook=unique)
    if manifest.get('schemaVersion') != 1:
        raise ValueError('scripting-repo.json schemaVersion must be 1')
    scripts = manifest.get('scripts')
    if not isinstance(scripts, list) or not scripts:
        raise ValueError('scripting-repo.json scripts must be a non-empty array')
    seen_slugs, seen_paths = set(), set()
    for item in scripts:
        slug, path = item.get('slug', ''), item.get('path', '')
        if not SLUG_RE.fullmatch(slug) or not 2 <= len(slug) <= 48:
            raise ValueError(f'Invalid slug: {slug!r}')
        if slug in seen_slugs:
            raise ValueError(f'Duplicate slug: {slug}')
        seen_slugs.add(slug)
        if not path or path.startswith(('/', '.')) or '..' in Path(path).parts or path in seen_paths:
            raise ValueError(f'Invalid or duplicate path: {path!r}')
        seen_paths.add(path)
        tags = item.get('tags', [])
        if len(tags) > 8 or any(not TAG_RE.fullmatch(t) for t in tags):
            raise ValueError(f'Invalid tags for {slug}: {tags}')
    return scripts


def build(root, output):
    scripts = load_manifest(root)
    output.mkdir(parents=True, exist_ok=False)
    for item in sorted(scripts, key=lambda s: s['slug']):
        slug, directory = item['slug'], item['path']
        project = root / directory
        if project.is_symlink() or not (project / 'script.json').is_file():
            raise ValueError(f'{directory}: missing script.json')
        files, seen, total = {}, set(), 0
        for path in sorted(project.rglob('*')):
            name = path.relative_to(project).as_posix()
            if '/' not in name and name.lower() in PREVIEW_FILES:
                continue
            key = unicodedata.normalize('NFC', name).casefold()
            if path.is_symlink() or key in seen or '\\' in name:
                raise ValueError(f'Unsafe or conflicting path: {path}')
            seen.add(key)
            if path.is_dir():
                continue
            data = path.read_bytes()
            if data.startswith(b'version https://git-lfs.github.com/spec/v1\n'):
                raise ValueError(f'Unresolved LFS pointer: {path}')
            total += len(data)
            files[name] = data
        if total > MAX_SCRIPT_BYTES:
            raise ValueError(f'{directory}: script folder exceeds 20 MiB')
        metadata = json.loads(files['script.json'], object_pairs_hook=unique)
        for field in ('name', 'icon', 'color', 'version'):
            if not str(metadata.get(field) or '').strip():
                raise ValueError(f'{directory}: script.json missing {field}')
        if not re.fullmatch(r'\d+\.\d+\.\d+', str(metadata['version'])):
            raise ValueError(f'{directory}: version must be SemVer X.Y.Z')
        entry = metadata.get('entry') or 'index.tsx'
        if entry not in files:
            raise ValueError(f'{directory}: missing entry {entry}')
        archive = output / f'{slug}.scripting'
        with ZipFile(archive, 'x') as z:
            for name, data in files.items():
                info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                z.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
        with ZipFile(archive) as z:
            if z.namelist() != list(files) or any(z.read(k) != v for k, v in files.items()):
                raise ValueError(f'Archive verification failed: {archive}')
        print(sha256(archive.read_bytes()).hexdigest(), archive.name)


def expired(releases, current):
    managed = [r for r in releases if not r['draft'] and not r['prerelease']
               and re.fullmatch(r'scripts-[0-9]+-[0-9]+', r['tag_name'])
               and r['author']['login'] == 'github-actions[bot]'
               and MARKER in (r.get('body') or '')]
    managed.sort(key=lambda r: (r['published_at'], r['id']), reverse=True)
    if not managed or managed[0]['id'] != current:
        raise ValueError('Current release is not the newest managed release; refusing cleanup')
    return managed[3:]


if __name__ == '__main__':
    if sys.argv[1] == 'expired':
        for release in expired(json.load(sys.stdin), int(sys.argv[2])):
            print(release['id'], release['tag_name'])
    elif sys.argv[1] == 'marker':
        print(MARKER)
    else:
        build(Path.cwd(), Path(sys.argv[1]))
