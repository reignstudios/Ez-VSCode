// The Ez extension's code: it starts the Ez ISP (`ez-isp`) and asks it where a name is defined.
//
// The server speaks the Language Server Protocol over its standard input and output: a `Content-Length`
// header, an empty line, then that many bytes of JSON. This file holds all of the client there is, and needs
// nothing but what VS Code provides. What the server writes to standard error is shown in the output channel
// "Ez".
'use strict';

const vscode = require('vscode');
const childProcess = require('child_process');

let channel;        // The output channel "Ez".
let server = null;  // The running server, or null.
let nextId = 1;
let waiting = new Map(); // The requests without an answer yet: id -> function that takes the answer.
let received = Buffer.alloc(0);

function activate(context) {
	channel = vscode.window.createOutputChannel('Ez');
	context.subscriptions.push(channel);

	startServer();

	context.subscriptions.push(vscode.languages.registerDefinitionProvider({ language: 'ez', scheme: 'file' }, { provideDefinition }));

	// A changed setting starts the server anew.
	context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
		if (!event.affectsConfiguration('ez.isp')) return;
		stopServer();
		startServer();
	}));
}

function deactivate() {
	stopServer();
}

function startServer() {
	const settings = vscode.workspace.getConfiguration('ez.isp');
	const path = settings.get('path') || 'ez-isp';
	const args = settings.get('arguments') || [];

	let started;
	try {
		started = childProcess.spawn(path, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
	} catch (error) {
		channel.appendLine(`The Ez ISP could not be started ('${path}'): ${error.message}`);
		return;
	}
	server = started;
	received = Buffer.alloc(0);
	channel.appendLine(`Started the Ez ISP: '${path}' ${args.join(' ')}`);

	started.on('error', error => {
		channel.appendLine(`The Ez ISP could not be started ('${path}'): ${error.message}`);
		channel.appendLine('Put the folder of `ez-isp` on the PATH, or set `ez.isp.path` to the full path of the program.');
		if (server === started) dropServer();
	});
	started.on('exit', code => {
		channel.appendLine(`The Ez ISP ended (exit code ${code}).`);
		if (server === started) dropServer();
	});
	started.stderr.on('data', data => channel.append(data.toString()));
	started.stdout.on('data', data => {
		if (server !== started) return;
		received = Buffer.concat([received, data]);
		readMessages();
	});
	started.stdin.on('error', () => { }); // The server ended while a message was written: `exit` reports it.

	request('initialize', { processId: process.pid, rootUri: null, capabilities: {} }).then(() => notify('initialized', {}));
}

function stopServer() {
	if (server === null) return;
	const stopped = server;
	request('shutdown', null).then(() => { });
	send(stopped, { jsonrpc: '2.0', method: 'exit' });
	dropServer();
	setTimeout(() => stopped.kill(), 2000); // In case it did not end by itself.
}

// Forgets the server, and answers every waiting request with nothing.
function dropServer() {
	server = null;
	for (const answer of waiting.values()) answer(null);
	waiting.clear();
}

function send(to, message) {
	const body = Buffer.from(JSON.stringify(message), 'utf8');
	try {
		to.stdin.write(`Content-Length: ${body.length}\r\n\r\n`);
		to.stdin.write(body);
	} catch (error) {
		channel.appendLine(`A message could not be sent to the Ez ISP: ${error.message}`);
	}
}

function notify(method, params) {
	if (server !== null) send(server, { jsonrpc: '2.0', method, params });
}

// Sends a request. The promise gets the result, or null when there is none (an error, or no server).
function request(method, params) {
	if (server === null) return Promise.resolve(null);
	const id = nextId++;
	return new Promise(resolve => {
		waiting.set(id, resolve);
		send(server, { jsonrpc: '2.0', id, method, params });
	});
}

// Takes every whole message out of what was received.
function readMessages() {
	while (true) {
		const headerEnd = received.indexOf('\r\n\r\n');
		if (headerEnd < 0) return;
		const match = /Content-Length: *(\d+)/i.exec(received.toString('ascii', 0, headerEnd));
		if (match === null) {
			received = received.subarray(headerEnd + 4);
			continue;
		}
		const length = parseInt(match[1], 10);
		const start = headerEnd + 4;
		if (received.length < start + length) return;
		const text = received.toString('utf8', start, start + length);
		received = received.subarray(start + length);

		let message;
		try { message = JSON.parse(text); } catch (error) { continue; }
		if (message.id === undefined || message.method !== undefined) continue; // Not an answer.
		const answer = waiting.get(message.id);
		if (answer === undefined) continue;
		waiting.delete(message.id);
		if (message.error) channel.appendLine(`The Ez ISP: ${message.error.message}`);
		answer(message.error ? null : message.result);
	}
}

// Jump to definition. The server reads the file as it is saved.
function provideDefinition(document, position) {
	const params = {
		textDocument: { uri: document.uri.toString() },
		position: { line: position.line, character: position.character }
	};
	return request('textDocument/definition', params).then(result => {
		if (!Array.isArray(result)) return null;
		const places = [];
		for (const place of result) {
			const start = new vscode.Position(place.range.start.line, place.range.start.character);
			const end = new vscode.Position(place.range.end.line, place.range.end.character);
			places.push(new vscode.Location(vscode.Uri.parse(place.uri), new vscode.Range(start, end)));
		}
		return places;
	});
}

module.exports = { activate, deactivate };
