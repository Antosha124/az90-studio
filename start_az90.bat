@echo off
title AZ90 studio Server
echo Starting AZ90 studio at http://127.0.0.1:8765/ ...
start "" "http://127.0.0.1:8765/"
python -m http.server 8765 --bind 127.0.0.1
