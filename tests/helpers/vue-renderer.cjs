const vue = require('vue');

function hostNode(type, text = '') {
  return { type, text, children: [], parent: null };
}

const renderer = vue.createRenderer({
  createElement: type => hostNode(type),
  createText: text => hostNode('text', text),
  createComment: text => hostNode('comment', text),
  setText: (target, text) => { target.text = text; },
  setElementText: (target, text) => { target.text = text; target.children = []; },
  parentNode: target => target.parent,
  nextSibling: target => target.parent?.children[target.parent.children.indexOf(target) + 1] || null,
  insert(target, parent, anchor) {
    if (target.parent) target.parent.children.splice(target.parent.children.indexOf(target), 1);
    target.parent = parent;
    const index = anchor ? parent.children.indexOf(anchor) : -1;
    parent.children.splice(index < 0 ? parent.children.length : index, 0, target);
  },
  remove(target) {
    if (target.parent) target.parent.children.splice(target.parent.children.indexOf(target), 1);
    target.parent = null;
  },
  patchProp: (target, key, _before, value) => { target[key] = value; },
});

async function flush(turns = 8) {
  for (let turn = 0; turn < turns; turn += 1) {
    await vue.nextTick();
    await Promise.resolve();
  }
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

module.exports = { renderer, hostNode, node: hostNode, flush, deferred, vue };
