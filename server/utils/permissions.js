// Admin sections a delegated admin can be given. The Main Admin always has all of them.
const PERMISSIONS = ['overview', 'users', 'tickets', 'contact', 'announcements', 'foods'];

// Main Admin = an admin who was not delegated through the invitation system.
const isMainAdmin = (u) => !!u && u.role === 'admin' && !u.delegatedAdmin;
const permsOf = (u) => {
  if (!u || u.role !== 'admin') return [];
  return u.delegatedAdmin ? (u.adminPermissions || []).filter((p) => PERMISSIONS.includes(p)) : [...PERMISSIONS];
};
const cleanPerms = (list) => (Array.isArray(list) ? [...new Set(list.map(String))] : null);

module.exports = { PERMISSIONS, isMainAdmin, permsOf, cleanPerms };
