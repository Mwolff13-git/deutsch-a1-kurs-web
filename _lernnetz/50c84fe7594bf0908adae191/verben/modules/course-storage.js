// Course-owned namespace. Backup protocol keys are unchanged; only storage slots differ.
(function (root) {
  'use strict';
  const prefix = 'a1-kurs:verben:';
  root.A1CourseVerbsStorage = Object.freeze({
    getItem(key) { return root.localStorage.getItem(prefix + key); },
    setItem(key, value) { root.localStorage.setItem(prefix + key, value); },
    removeItem(key) { root.localStorage.removeItem(prefix + key); }
  });
})(window);
