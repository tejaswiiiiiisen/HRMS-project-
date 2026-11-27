const Note = require('../models/Note');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');

// Card dimensions for collision detection & auto-arrange
const CARD_W = 340; // 320px card + 20px gap
const CARD_H = 190; // 170px card + 20px gap
const GRID_SNAP = 20;

/**
 * Find the first available position on the canvas that doesn't overlap
 * with any existing notes. Scans left-to-right, top-to-bottom.
 */
function findFreePosition(existingNotes, canvasWidth = 1200) {
    const cols = Math.max(1, Math.floor(canvasWidth / CARD_W));

    for (let row = 0; row < 100; row++) {
        for (let col = 0; col < cols; col++) {
            const x = col * CARD_W + GRID_SNAP;
            const y = row * CARD_H + GRID_SNAP;

            const overlaps = existingNotes.some(n => {
                return (
                    x < n.x + 320 &&
                    x + 320 > n.x &&
                    y < n.y + 170 &&
                    y + 170 > n.y
                );
            });

            if (!overlaps) return { x, y };
        }
    }
    // Fallback: stack below everything
    const maxY = existingNotes.reduce((max, n) => Math.max(max, n.y), 0);
    return { x: GRID_SNAP, y: maxY + CARD_H };
}

// @desc    Get all notes for the authenticated user
// @route   GET /api/notes
// @access  Private
exports.getNotes = asyncHandler(async (req, res) => {
    const notes = await Note.find({ user: req.user.id })
        .sort({ pinned: -1, createdAt: -1 })
        .lean();

    res.status(200).json({
        success: true,
        count: notes.length,
        data: notes,
    });
});

// @desc    Create a new note
// @route   POST /api/notes
// @access  Private
exports.createNote = asyncHandler(async (req, res) => {
    const { title, description, priority, pinned } = req.body;

    if (!title || !title.trim()) {
        throw new AppError('Title is required.', 400);
    }

    if (title.length > 80) {
        throw new AppError('Title cannot exceed 80 characters.', 400);
    }

    if (description && description.length > 500) {
        throw new AppError('Description cannot exceed 500 characters.', 400);
    }

    // Find free position for the new note
    const existingNotes = await Note.find({ user: req.user.id }).select('x y').lean();
    const position = findFreePosition(existingNotes);

    const note = await Note.create({
        user: req.user.id,
        title: title.trim(),
        description: description?.trim() || '',
        priority: priority || null,
        pinned: !!pinned,
        x: position.x,
        y: position.y,
    });

    res.status(201).json({
        success: true,
        message: 'Note created successfully',
        data: note,
    });
});

// @desc    Update a note (content, priority, pin)
// @route   PUT /api/notes/:id
// @access  Private (owner only)
exports.updateNote = asyncHandler(async (req, res) => {
    const note = await Note.findOne({ _id: req.params.id, user: req.user.id });

    if (!note) {
        throw new AppError('Note not found.', 404);
    }

    const { title, description, priority, pinned } = req.body;

    if (title !== undefined) {
        if (!title.trim()) throw new AppError('Title is required.', 400);
        if (title.length > 80) throw new AppError('Title cannot exceed 80 characters.', 400);
        note.title = title.trim();
    }

    if (description !== undefined) {
        if (description.length > 500) throw new AppError('Description cannot exceed 500 characters.', 400);
        note.description = description.trim();
    }

    if (priority !== undefined) note.priority = priority;
    if (pinned !== undefined) note.pinned = pinned;

    await note.save();

    res.status(200).json({
        success: true,
        message: 'Note updated successfully',
        data: note,
    });
});

// @desc    Update note position (x, y) — called after drag
// @route   PATCH /api/notes/:id/position
// @access  Private (owner only)
exports.updatePosition = asyncHandler(async (req, res) => {
    const { x, y } = req.body;

    if (x === undefined || y === undefined) {
        throw new AppError('Both x and y coordinates are required.', 400);
    }

    const note = await Note.findOneAndUpdate(
        { _id: req.params.id, user: req.user.id },
        { x: Math.round(x), y: Math.round(y) },
        { returnDocument: 'after' }
    );

    if (!note) {
        throw new AppError('Note not found.', 404);
    }

    res.status(200).json({
        success: true,
        data: note,
    });
});

// @desc    Delete a note
// @route   DELETE /api/notes/:id
// @access  Private (owner only)
exports.deleteNote = asyncHandler(async (req, res) => {
    const note = await Note.findOneAndDelete({ _id: req.params.id, user: req.user.id });

    if (!note) {
        throw new AppError('Note not found.', 404);
    }

    res.status(200).json({
        success: true,
        message: 'Note deleted successfully',
    });
});

// @desc    Auto-arrange all notes into a clean grid layout
// @route   POST /api/notes/arrange
// @access  Private
exports.autoArrange = asyncHandler(async (req, res) => {
    const notes = await Note.find({ user: req.user.id })
        .sort({ pinned: -1, createdAt: -1 });

    const canvasWidth = 1200;
    const cols = Math.max(1, Math.floor(canvasWidth / CARD_W));

    const ops = notes.map((note, index) => {
        const col = index % cols;
        const row = Math.floor(index / cols);
        const x = col * CARD_W + GRID_SNAP;
        const y = row * CARD_H + GRID_SNAP;

        return Note.updateOne(
            { _id: note._id },
            { x, y }
        );
    });

    await Promise.all(ops);

    // Re-fetch with updated positions
    const updatedNotes = await Note.find({ user: req.user.id })
        .sort({ pinned: -1, createdAt: -1 })
        .lean();

    res.status(200).json({
        success: true,
        message: 'Notes arranged successfully',
        data: updatedNotes,
    });
});
