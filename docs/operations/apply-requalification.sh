#!/bin/bash
# Keep the reviewed script and both patches together.
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C
umask 077
die() { echo "$*" >&2; exit 1; }
script_dir=$(cd -- "$(dirname -- "$0")" && pwd -P)
root=
if [[ ${1:-} == --copy ]]; then
    (( EUID != 0 )) || die "Run copy tests as an unprivileged user"
    root=$(realpath -e -- "${2:?copy root required}")
    [[ $root == "$HOME"/.cache/publisher-requal/* ]] || die "Unexpected copy root"
    shift 2
else
    (( EUID == 0 )) || die "Root required for the installed publisher"
fi
declare -A target=(
    [catalog_functional.py]="$root/usr/local/libexec/aw-private-publish/catalog_functional.py"
    [catalog_edge.py]="$root/usr/local/libexec/aw-private-publish/catalog_edge.py"
    [catalog_check.py]="$root/usr/local/libexec/aw-private-publish/catalog_check.py"
    [probe_filters.py]="$root/usr/local/libexec/aw-private-publish/probe_filters.py"
    [catalog_browser.cjs]="$root/usr/local/libexec/aw-private-publish/catalog_browser.cjs"
    [publisher.py]="$root/usr/local/libexec/aw-private-publish/publisher.py"
    [admission.py]="$root/usr/local/libexec/aw-private-publish/admission.py"
    [policy.json]="$root/etc/aw-private-publish/policy.json"
)
declare -A before=(
    [catalog_functional.py]=a989a182b966ad215d5a03f28f2e52327f6a649c3e3489a63b9a8beb853556e2
    [catalog_edge.py]=e26388f9dd7eb8272a4075ffbcd7eccc9b0f2f5e75eb1193dc57f8ab63c58dad
    [catalog_check.py]=5fa1766576be445d439c7f7b8914d745ce4e5f5c04b3192d8000869834914714
    [probe_filters.py]=35bb73ad89822498ea5f953bb3fe3c40701fee7c7979ace583f6d45ac2adaff6
    [catalog_browser.cjs]=63c1790e6d93998d0eee4f43b4ffc27f03ccfaed96044629c59d4577be7d6ee2
    [publisher.py]=029bb5513b2e76d264b6491b399d0ca6c530945323a41de8e06baba646340e64
    [admission.py]=6038c0af3b08f5c47475fd9f98d061b7266a4802399936e4c3ff5c0e29494d03
    [policy.json]=19a0b50d53c84c38dcce454f2c3129d263061ef73dcaf9b0217057d051e97cf3
)
declare -A after=(
    [catalog_functional.py]=dc807f6014fc321b65e1f26b6fa045061b5c1f54073bda337f5f31482c8ec7b8
    [catalog_edge.py]=5160d6e8a984d7433ea2ef738b422975efab1da6e2d9683918381b51c5f61608
    [catalog_check.py]=c33833079bae085035d52d0f616266d4a08a4af6a6aa2b6f9219c146d88c0597
    [probe_filters.py]=312dff212396f31036fd15320db11b604068b4f4f58fec3ec60d69e1488fbd84
    [catalog_browser.cjs]=fe64617619c1e34b67388c42d25df727d5f5c9701a25e3a1267b60b21d4195d0
    [publisher.py]=290f697f03e59500c38016d88a8feedfe6a8e6f7bc277af49c51f2ab911eb933
    [admission.py]=1d93b2d23720b62f9d4e3b1c747a39b41079e8e2c05138c1cc809f985ce5a7d8
    [policy.json]=ca3d9611d802e5a05b1bf7706a661eea5753783bc52a9e18f0d230b28db87458
)
files=(admission.py catalog_functional.py catalog_edge.py catalog_check.py probe_filters.py catalog_browser.cjs publisher.py policy.json)
digest() { sha256sum < "$1" | cut -d' ' -f1; }
matches() { [[ $(digest "$1") == "$2" ]]; }
replace_file() {
    local src=$1 dest=$2 temp
    temp=$(mktemp -- "${dest}.XXXXXXXX") || return 1
    # Retain deployed ownership, mode and extended attributes.
    cp --preserve=all -- "$dest" "$temp" &&
        chmod u+w "$temp" &&
        cat -- "$src" > "$temp" &&
        chmod --reference="$dest" "$temp" &&
        sync -f "$temp" &&
        mv -Tf -- "$temp" "$dest" &&
        sync -f "$(dirname "$dest")" && return 0
    rm -f -- "$temp"
    return 1
}
restore() {
    local f
    for f in "${files[@]}"; do
        matches "$backup/$f" "${before[$f]}" || return 1
        matches "${target[$f]}" "${after[$f]}" || matches "${target[$f]}" "${before[$f]}" || return 1
    done
    for f in "${files[@]}"; do
        matches "${target[$f]}" "${before[$f]}" || replace_file "$backup/$f" "${target[$f]}" || return 1
        matches "${target[$f]}" "${before[$f]}" || return 1
    done
}
exec 9< "$root/var/lib/aw-private-publish/private/lock"
flock -xn 9 || die "Publisher busy"
for f in "${files[@]}"; do
    dest=${target[$f]}
    [[ -f $dest && ! -L $dest && $(stat -c '%u:%h' "$dest") == "$EUID:1" ]] || die "Unexpected target $dest"
done
if [[ $# == 2 && $1 == rollback ]]; then
    backup=$(realpath -e -- "$2")
    [[ $(dirname "$backup") == "$root/root" && ${backup##*/} == aw-publisher-backup-* &&
       $(stat -c '%u:%a' "$backup") == "$EUID:700" ]] || die "Unexpected backup directory"
    restore || die "Rollback refused or incomplete: $backup"
    echo "Original files verified"
    exit 0
fi
[[ $# == 1 && $1 == apply ]] || die "Usage: $0 [--copy ROOT] apply | rollback BACKUP"
for f in "${files[@]}"; do
    matches "${target[$f]}" "${before[$f]}" || die "Unexpected input: $f"
done
backup=$(mktemp -d "$root/root/aw-publisher-backup-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXXXX")
echo "Backup: $backup"
stage=$backup/stage
mkdir "$stage"
for f in "${files[@]}"; do
    cp -p -- "${target[$f]}" "$backup/$f"
    matches "$backup/$f" "${before[$f]}" || die "Backup mismatch: $f"
    cp -- "$backup/$f" "$stage/$f"
    chmod u+w "$stage/$f"
done
cp -- "$script_dir/publisher-requalification.patch" "$stage/diff"
matches "$stage/diff" 55990319966e4015b1165334f704a84baa56bc1225355f4a7df36175db1ddad6 || die "Unexpected patch"
patch --batch --forward --fuzz=0 -p1 -d "$stage" < "$stage/diff"
cp -- "$script_dir/publisher-functional.patch" "$stage/functional.diff"
matches "$stage/functional.diff" b8172bc0d80fad628bfd49cb8e9808cb28dfd04c009929a7d057d1daa5224b95 || die "Unexpected functional patch"
patch --batch --forward --fuzz=0 -p1 -d "$stage" < "$stage/functional.diff"
for f in "${files[@]}"; do
    matches "$stage/$f" "${after[$f]}" || die "Staging mismatch: $f"
done
sync -f "$backup"
# On power loss the pilot can restore either a partial or complete installation.
recover() {
    local rc=$?
    trap - EXIT INT TERM HUP
    restore || die "Rollback incomplete: $backup"
    echo "Restored originals from $backup" >&2
    exit "$rc"
}
trap recover EXIT
trap 'exit 1' INT TERM HUP
for f in "${files[@]}"; do
    replace_file "$stage/$f" "${target[$f]}"
    matches "${target[$f]}" "${after[$f]}" || die "Installed mismatch: $f"
done
trap - EXIT INT TERM HUP
echo "Requalified files verified"
