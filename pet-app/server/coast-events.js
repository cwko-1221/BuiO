'use strict';
// Links the quest routes to the live coast without either loading the other.
const { EventEmitter } = require('node:events');

module.exports = { events: new EventEmitter() };
