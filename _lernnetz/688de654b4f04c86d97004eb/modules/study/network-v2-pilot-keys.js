export const readingPilot='sgrp:3:reading';
export const meetingPilot='sub:freizeit:meet-invitations';
export const readGroups=Object.freeze(['einkauf-essen','zahlen-uhrzeit','wohnen-alltag','termine-formulare','zugfahrt','wege-unterkunft']);
export const meetGroups=Object.freeze(['Z','O','F','A','S','W']);
export const isPilotGroupKey=key=>typeof key==='string'&&(readGroups.includes(key)||meetGroups.includes(key));
