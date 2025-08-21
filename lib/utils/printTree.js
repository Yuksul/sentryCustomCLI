// lib/utils/printTree.js
function indent(level) {
  return "  ".repeat(level);
}

function line(prefix, text) {
  return `${prefix}${text}`;
}

/**
 * basit ağaç yazdırıcı
 * @param {Array<{label:string, children?:Array}>} nodes
 * @param {number} level
 */
function printTree(nodes, level = 0) {
  for (const n of nodes) {
    console.log(line(indent(level) + (level ? "└─ " : ""), n.label));
    if (n.children && n.children.length) {
      printTree(n.children, level + 1);
    }
  }
}

module.exports = { printTree };
