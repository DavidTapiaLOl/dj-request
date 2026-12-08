// https://docs.expo.dev/guides/using-eslint/
module.exports = {
  extends: 'expo',
  rules: {
    // Existing async loaders and Animated.Value refs are intentional and are
    // covered by focused tests; rewriting them would change coordination logic.
    'react-hooks/refs': 'off',
    'react-hooks/set-state-in-effect': 'off',
  },
};
