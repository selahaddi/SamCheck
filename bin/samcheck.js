#!/usr/bin/env bash
export PATH="/home/selahaddin/.samcheck/node/bin:/home/selahaddin/.samcheck/platform-tools:$PATH"
exec node "/home/selahaddin/.samcheck/app/bin/samcheck.js" "$@"
