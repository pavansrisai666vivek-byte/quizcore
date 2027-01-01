const { Readable, Writable, Duplex, Transform, pipeline } = require('stream');
const { promisify } = require('util');

const pipelineAsync = promisify(pipeline);

/**
 * Node.js Streams Service (Module 7).
 * Provides reusable Readable, Writable, Duplex, and Transform stream implementations
 * along with explicit backpressure and error-handling demonstrations.
 */

/**
 * Custom Readable stream that emits array items one-by-one as JSON-line Buffers.
 */
class ArrayReadableStream extends Readable {
  constructor(items = [], options = {}) {
    super(options);
    this.items = items;
    this.index = 0;
  }

  _read() {
    if (this.index >= this.items.length) {
      this.push(null); // Signal EOF
      return;
    }
    const chunk = Buffer.from(JSON.stringify(this.items[this.index]) + '\n', 'utf8');
    this.index += 1;
    this.push(chunk);
  }
}

/**
 * Custom Duplex stream that tracks bytes flowing through it while passing chunks onward.
 * Demonstrates full-duplex read/write stream mechanics in Node.js (Module 7).
 */
class ByteAuditDuplexStream extends Duplex {
  constructor(options = {}) {
    super(options);
    this.bytesProcessed = 0;
    this.chunksProcessed = 0;
    this.internalQueue = [];
  }

  _write(chunk, encoding, callback) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding);
    this.bytesProcessed += buf.length;
    this.chunksProcessed += 1;
    this.internalQueue.push(buf);
    this._flushQueue();
    callback();
  }

  _final(callback) {
    this.internalQueue.push(null);
    this._flushQueue();
    callback();
  }

  _read() {
    this._flushQueue();
  }

  _flushQueue() {
    while (this.internalQueue.length > 0) {
      const nextChunk = this.internalQueue[0];
      const canContinue = this.push(nextChunk);
      this.internalQueue.shift();
      if (!canContinue || nextChunk === null) {
        break;
      }
    }
  }
}

/**
 * Custom Transform stream that splits incoming binary/UTF-8 Buffer chunks
 * cleanly on newline boundaries so partial lines across chunks are never corrupted.
 */
class LineSplitterTransform extends Transform {
  constructor(options = {}) {
    super({ ...options, readableObjectMode: true });
    this.leftover = '';
    this.lineNumber = 0;
  }

  _transform(chunk, encoding, callback) {
    try {
      const text = this.leftover + chunk.toString('utf8');
      const lines = text.split(/\r?\n/);
      // Keep the trailing incomplete fragment for the next chunk
      this.leftover = lines.pop() || '';

      for (const line of lines) {
        this.lineNumber += 1;
        if (line.trim().length > 0) {
          this.push({ lineNumber: this.lineNumber, raw: line });
        }
      }
      callback();
    } catch (err) {
      callback(err);
    }
  }

  _flush(callback) {
    try {
      if (this.leftover.trim().length > 0) {
        this.lineNumber += 1;
        this.push({ lineNumber: this.lineNumber, raw: this.leftover });
      }
      callback();
    } catch (err) {
      callback(err);
    }
  }
}

/**
 * Custom Writable stream that collects processed items with explicit backpressure support
 * via highWaterMark and async write callback.
 */
class BatchCollectorWritable extends Writable {
  constructor(onBatch, options = {}) {
    super({ ...options, objectMode: true, highWaterMark: options.highWaterMark || 16 });
    this.onBatch = onBatch;
    this.buffer = [];
    this.batchSize = options.batchSize || 25;
  }

  async _write(record, encoding, callback) {
    try {
      this.buffer.push(record);
      if (this.buffer.length >= this.batchSize) {
        const batch = this.buffer.splice(0, this.buffer.length);
        await this.onBatch(batch);
      }
      callback();
    } catch (err) {
      callback(err);
    }
  }

  async _final(callback) {
    try {
      if (this.buffer.length > 0) {
        const batch = this.buffer.splice(0, this.buffer.length);
        await this.onBatch(batch);
      }
      callback();
    } catch (err) {
      callback(err);
    }
  }
}

/**
 * Runs an interactive Module 7 demonstration combining Readable, Duplex, Transform,
 * and Writable streams with pipe()/pipeline() and backpressure handling.
 */
const runStreamPipelineDemo = async (sampleRecords = []) => {
  const input = sampleRecords.length
    ? sampleRecords
    : [
        { topic: 'Readable Streams', status: 'active' },
        { topic: 'Transform Streams', status: 'active' },
        { topic: 'Backpressure Handling', status: 'active' }
      ];

  const readable = new ArrayReadableStream(input, { highWaterMark: 32 });
  const duplexAudit = new ByteAuditDuplexStream();
  const uppercaseTransform = new Transform({
    transform(chunk, encoding, callback) {
      callback(null, Buffer.from(chunk.toString('utf8').toUpperCase(), 'utf8'));
    }
  });

  const collectedChunks = [];
  const writable = new Writable({
    highWaterMark: 16,
    write(chunk, encoding, callback) {
      collectedChunks.push(chunk.toString('utf8').trim());
      callback();
    }
  });

  await pipelineAsync(readable, duplexAudit, uppercaseTransform, writable);

  return {
    inputCount: input.length,
    bytesProcessed: duplexAudit.bytesProcessed,
    chunksProcessed: duplexAudit.chunksProcessed,
    transformedOutput: collectedChunks
  };
};

module.exports = {
  pipelineAsync,
  ArrayReadableStream,
  ByteAuditDuplexStream,
  LineSplitterTransform,
  BatchCollectorWritable,
  runStreamPipelineDemo
};
