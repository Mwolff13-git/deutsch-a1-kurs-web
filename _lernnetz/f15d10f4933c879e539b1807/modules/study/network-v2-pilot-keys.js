export const readingPilot='sgrp:3:reading';
export const meetingPilot='sub:freizeit:meet-invitations';
export const readGroups=Object.freeze(['einkauf-essen','zahlen-uhrzeit','wohnen-alltag','termine-formulare','zugfahrt','wege-unterkunft']);
export const meetGroups=Object.freeze(['Z','O','F','A','S','W']);
export const isPilotGroupKey=key=>typeof key==='string'&&(readGroups.includes(key)||meetGroups.includes(key));
// Session syntax validation only; the view resolves the key against the
// exact active branch and rejects an otherwise valid key from another parent.
export const isFullBranchGroupKey=key=>typeof key==='string'&&
 /^(?:f:[a-z0-9-]{1,48}|p:[a-zA-Z0-9][a-zA-Z0-9._-]{0,149})$/u.test(key);
