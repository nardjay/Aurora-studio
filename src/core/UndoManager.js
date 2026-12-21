/**
 * UndoManager.js - Snapshot-based undo/redo history for scene mutations.
 */

export class UndoManager {
    constructor(maxSteps = 50) {
        this.maxSteps = maxSteps;
        this.undoStack = [];
        this.redoStack = [];
    }

    pushState(label, snapshotJson) {
        const last = this.undoStack[this.undoStack.length - 1];
        if (last && last.snapshot === snapshotJson) return;
        this.undoStack.push({ label, snapshot: snapshotJson, time: Date.now() });
        if (this.undoStack.length > this.maxSteps) {
            this.undoStack.shift();
        }
        this.redoStack.length = 0;
    }

    canUndo() {
        return this.undoStack.length > 1;
    }

    canRedo() {
        return this.redoStack.length > 0;
    }

    undo() {
        if (!this.canUndo()) return null;
        const current = this.undoStack.pop();
        this.redoStack.push(current);
        return this.undoStack[this.undoStack.length - 1];
    }

    redo() {
        if (!this.canRedo()) return null;
        const next = this.redoStack.pop();
        this.undoStack.push(next);
        return next;
    }

    clear() {
        this.undoStack.length = 0;
        this.redoStack.length = 0;
    }
}
