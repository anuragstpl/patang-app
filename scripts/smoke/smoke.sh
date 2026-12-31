#!/usr/bin/env bash
# Smoke test on an emulator: the title (kites already flying), sky 1 on autopilot until the
# rival is cut (or a minute), the results, the kite collection, back to the title.
PKG=com.anuragstpl.patang
source "$(dirname "$0")/${SMOKE_HEAD:-head.sh}"
shot 01-title
connect
js "JSON.stringify({banner: getComputedStyle(document.documentElement).getPropertyValue('--banner'), top: getComputedStyle(document.documentElement).getPropertyValue('--top'), text: __g.text().slice(0,60), gl: !!document.createElement('canvas').getContext('webgl2')})"
js "__g.auto(1, 15)"
shot 02-sky
js "(async()=>{for(let i=0;i<60&&!document.querySelector('#btn-next');i++) await new Promise(r=>setTimeout(r,1000)); if(!document.querySelector('#btn-next')) await __round.end(); await new Promise(r=>setTimeout(r,3500)); return __g.text().slice(0,200)})()"
shot 03-result
js "(async()=>{__g.go.kites(); await new Promise(r=>setTimeout(r,1500)); return __g.text().slice(0,200)})()"
shot 04-kites
js "(async()=>{__g.go.title(); await new Promise(r=>setTimeout(r,3000)); return __g.core('state',{})})()"
shot 05-title
finish
