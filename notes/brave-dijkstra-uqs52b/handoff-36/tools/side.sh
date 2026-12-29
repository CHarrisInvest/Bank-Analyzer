#!/bin/bash
# side.sh new NAME      a separate copy of the current working tree (a detached worktree outside the repository)
# side.sh patch NAME ID the copy's changes since it was made, as evidence ID.txt for the next save
# side.sh land NAME     three-way apply of those changes onto the main tree; touches neither index nor branch
set -e; export PATH=/opt/node24/bin:$PATH; SP=/tmp/claude-0/s/953809121399/scratchpad; R=/home/user/Bank-Analyzer; W=$SP/side/$2; cd $R
snap() { ( cd "$1"; T=$(mktemp -u); cp "$(git rev-parse --git-path index)" $T; GIT_INDEX_FILE=$T git add -A; GIT_INDEX_FILE=$T git write-tree; rm -f $T ); }
case $1 in
new) mkdir -p $SP/side; TREE=$(snap $R); git worktree add --detach $W HEAD >/dev/null 2>&1
  git diff --binary HEAD $TREE > $W.start.patch; [ -s $W.start.patch ] && (cd $W; git apply --binary $W.start.patch)
  [ "$(snap $W)" = "$TREE" ] || { echo "copy differs"; exit 1; }; echo $TREE > $W.tree
  (cd $W/denovo; pnpm install --offline --frozen-lockfile 2>&1 | tail -1); echo "copy $W from tree $TREE";;
patch) git diff --binary $(cat $W.tree) $(snap $W) > $W.patch; cp $W.patch $(cat $SP/S)/evidence/$3.txt; wc -c $W.patch; sha256sum $W.patch;;
land) git diff --binary $(cat $W.tree) $(snap $W) > $W.patch; T=$(mktemp -u); cp .git/index $T; GIT_INDEX_FILE=$T git add -A
  GIT_INDEX_FILE=$T git apply --3way --binary $W.patch; E=$?; rm -f $T; git diff --cached --quiet && echo "main index untouched"; exit $E;;
esac
