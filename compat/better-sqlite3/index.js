'use strict';

// The Node preparation pass keeps the npm-installed native driver beside this
// shim as better-sqlite3-native; only the shipped Bun backend uses bun:sqlite.
if (typeof Bun === 'undefined') {
	module.exports = require('better-sqlite3-native');
	return;
}

const { Database: BunDatabase } = require('bun:sqlite');

const kDb = Symbol('db');
const kStatement = Symbol('statement');
const kOpen = Symbol('open');
const kSafeIntegers = Symbol('safeIntegers');

function SqliteError(message, code, errno) {
	if (new.target == null) {
		return new SqliteError(message, code, errno);
	}
	Error.call(this, message);
	Object.defineProperty(this, 'message', { value: '' + message, writable: true, enumerable: false, configurable: true });
	Error.captureStackTrace(this, SqliteError);
	this.code = code;
	this.errno = errno;
}
Object.setPrototypeOf(SqliteError, Error);
Object.setPrototypeOf(SqliteError.prototype, Error.prototype);
Object.defineProperty(SqliteError.prototype, 'name', { value: 'SqliteError', writable: true, enumerable: false, configurable: true });

// bun:sqlite reports the extended result code in `errno` (e.g. 1299 for
// SQLITE_CONSTRAINT_NOTNULL); Strapi's sqlite dialect branches on the primary
// code (19), which is the low byte of every extended code.
function normalizeError(err) {
	if (err instanceof SqliteError) {
		return err;
	}
	if (err != null && typeof err.code === 'string' && err.code.startsWith('SQLITE_') && typeof err.errno === 'number') {
		const wrapped = new SqliteError(err.message, err.code, err.errno & 0xff);
		Object.defineProperty(wrapped, 'stack', { value: err.stack, writable: true, enumerable: false, configurable: true });
		return wrapped;
	}
	return err;
}

function assertOpen(db) {
	if (!db[kOpen]) {
		throw new TypeError('The database connection is not open');
	}
}

function toRow(row) {
	for (const key in row) {
		const value = row[key];
		if (value instanceof Uint8Array) {
			row[key] = Buffer.from(value);
		}
	}
	return row;
}

class Statement {
	constructor(db, statement) {
		this[kDb] = db;
		this[kStatement] = statement;
	}

	get reader() {
		return this[kStatement].reader;
	}

	safeIntegers(toggle) {
		assertOpen(this[kDb]);
		this[kStatement].safeIntegers(toggle === undefined ? true : Boolean(toggle));
		return this;
	}

	all(...args) {
		assertOpen(this[kDb]);
		if (!this[kStatement].reader) {
			throw new TypeError('This statement does not return data. Use run() instead');
		}
		try {
			return this[kStatement].all(...args).map(toRow);
		} catch (err) {
			throw normalizeError(err);
		}
	}

	run(...args) {
		assertOpen(this[kDb]);
		try {
			return this[kStatement].run(...args);
		} catch (err) {
			throw normalizeError(err);
		}
	}
}

function Database(filename, options) {
	if (new.target == null) {
		return new Database(filename, options);
	}
	if (filename == null) {
		filename = '';
	}
	if (typeof filename !== 'string') {
		throw new TypeError('Expected first argument to be a string');
	}
	if (options == null) {
		options = {};
	}
	if (typeof options !== 'object') {
		throw new TypeError('Expected second argument to be an options object');
	}

	let name = filename.trim();
	if (name === '') {
		name = ':memory:';
	}

	this[kOpen] = true;
	this[kSafeIntegers] = false;
	try {
		// `nativeBinding` is deliberately dropped: there is no addon to load.
		this[kDb] = new BunDatabase(name, { readonly: Boolean(options.readonly) });
	} catch (err) {
		this[kOpen] = false;
		throw normalizeError(err);
	}
	// Knex's sqlite DDL and transaction code branches on `pragma foreign_keys`,
	// which better-sqlite3 enables on open and bun:sqlite leaves off.
	this[kDb].exec('PRAGMA foreign_keys = ON');
}

Database.prototype.prepare = function prepare(sql) {
	assertOpen(this);
	let statement;
	try {
		statement = this[kDb].prepare(sql);
	} catch (err) {
		throw normalizeError(err);
	}
	if (this[kSafeIntegers]) {
		statement.safeIntegers(true);
	}
	return new Statement(this, statement);
};

Database.prototype.defaultSafeIntegers = function defaultSafeIntegers(toggle) {
	this[kSafeIntegers] = toggle === undefined ? true : Boolean(toggle);
	return this;
};

Database.prototype.close = function close() {
	if (this[kOpen]) {
		this[kOpen] = false;
		this[kDb].close();
	}
	return this;
};

module.exports = Database;
module.exports.SqliteError = SqliteError;