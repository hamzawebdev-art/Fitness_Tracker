const mongoose = require('mongoose');
// tiny key/value markers (for example "the food library was already filled once")
module.exports = mongoose.model('AppFlag', new mongoose.Schema({ key: { type: String, unique: true }, value: { type: String, default: '1' } }, { timestamps: true }));
