#!/bin/bash
# pack.sh FILE...: prints files into the job's log, packed, with their checksum, so that they can be read where artifacts cannot be downloaded.
for f in "$@"; do n=$(basename $f); echo "PACKSUM $n $(sha256sum < $f | cut -c1-64) $(wc -c < $f)"; xz -9e -c $f | base64 -w 3000 | sed "s/^/PACK $n /"; echo "PACKEND $n"; done
