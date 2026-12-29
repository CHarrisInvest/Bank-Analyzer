#!/bin/bash
# clock.sh NAME=AGENT [minutes]: after 45 minutes says where that agent's time has gone, unless $SP/clock.stop exists
SP=/tmp/claude-0/s/953809121399/scratchpad; rm -f $SP/clock.stop; for i in $(seq 1 $(( ${2:-45}*6 ))); do [ -e $SP/clock.stop ] && { echo "finished in time"; exit 0; }; sleep 10; done; echo "PAST ${2:-45} MINUTES"; python3 $SP/tools/timing.py "$1"
