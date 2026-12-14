/*
 * Copyright (C) 2026 MrHunor, siryanni
 * LICENSE: GNU General Public License v3 (GPLv3)
 */

document.addEventListener('DOMContentLoaded', () => {
    // 1.URL-parameter
    const urlParams = new URLSearchParams(window.location.search);
    const algoKey = urlParams.get('algo') || 'bfs';
    
    // 1.2. Backend-URL over central config
    const backendBase = getBackendBase();

        // frontend key -> backend algo name (see src/defs/implemented.h)
    const apiAlgoNames = {
        bfs: 'BFS',
        dfs: 'DFS',
        bibfs: 'BIBFS',
        dij: 'dijkstra',
        astar: 'ASTAR',
        greedy: 'GBFS',
        bf: 'bellman-ford'
    };

    // tile values sent to the backend (matches the tool buttons):
    // -1 = wall, 1 = default, 5 = hard. (0 is NOT allowed for A*)
    // Unweighted algos get the same map, backend treats -1 as blocked.
    const TILE_WALL = -1;
    const TILE_DEFAULT = 1;
    const TILE_HARD = 5;

    // 2. title adjust 
    const algoNames = {
        bfs: "Breadth First Search",
        dfs: "Depth First Search",
        dij: "Dijkstra",
        astar: "A*",
        bibfs: "Bidirectional BFS",
        greedy: "Greedy Best-First-Search",
        jps: "Jump Point Search",
        ds: "D*",
        bf: "Bellman-Ford",
        fw: "Floyd-Warshall"
    };

    const algoTitleElem = document.getElementById('algo-title');
    if (algoTitleElem) {
        algoTitleElem.innerText = algoNames[algoKey] || "Visualization";
    }

    const container = document.getElementById('path-grid');
    const startBtn = document.getElementById('start-btn');
    const resetBtn = document.getElementById('reset-btn');
    const speedSlider = document.getElementById('speed-slider');
    const speedValSpan = document.getElementById('speed-val');
    const stopBtn = document.getElementById('stop-btn');
    const messageBox = document.getElementById('path-message');

    function showMessage(text) {
        if (!messageBox) return;
        messageBox.innerText = text;
        messageBox.hidden = false;
    }

    function hideMessage() {
        if (messageBox) messageBox.hidden = true;
    }

        const statsBox = document.getElementById('path-stats');

    function showStats(timeNs, visited, pathLength) {
        if (!statsBox) return;
        document.getElementById('stat-time').innerText =
            timeNs !== undefined ? `${(timeNs / 1_000_000).toFixed(2)} ms` : '–';
        document.getElementById('stat-visited').innerText = visited;
        document.getElementById('stat-path').innerText = pathLength > 0 ? pathLength : 'none';
        statsBox.hidden = false;
    }

    function hideStats() {
        if (statsBox) statsBox.hidden = true;
    }

    let animationSpeed = 200;
    let isCancelled = false;
    let currentTool = 'wall'; //see "TILE_..."!

    // 3.tool selct listener
    document.querySelectorAll('.tool-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');
            currentTool = e.currentTarget.dataset.tool;
        });
    });

    // 4. web audio stuffies
    let audioCtx = null;
    function playTone(frequency) {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.08);
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.08);
    }

    // 5. speed listener
    if (speedSlider) {
        speedSlider.addEventListener('input', (e) => {
            animationSpeed = parseInt(e.target.value);
            if (speedValSpan) speedValSpan.innerText = animationSpeed;
        });
    }

    // 6. stop listener
    if (stopBtn) {
        stopBtn.addEventListener('click', () => {
            isCancelled = true;
        });
    }

    // 7.grid config and generation 
    let ROWS = 15;
    let COLS = 25;
    let grid = [];
    let startPos = { r: 7, c: 4 };
    let goalPos = { r: 7, c: 20 };
    let isMouseDown = false;
    let dragging = null; // 'start', 'goal' or null
    function generateGrid() {
        if (!container) return;
        container.innerHTML = '';
        grid = [];
        container.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;

        for (let r = 0; r < ROWS; r++) {
            let currentRow = [];
            for (let c = 0; c < COLS; c++) {
                const cell = document.createElement('div');
                cell.classList.add('grid-cell');
                cell.dataset.row = r;
                cell.dataset.col = c;

                if (r === startPos.r && c === startPos.c) {
                    cell.classList.add('start');
                } else if (r === goalPos.r && c === goalPos.c) {
                    cell.classList.add('goal');
                }

                container.appendChild(cell);
                currentRow.push(TILE_DEFAULT);
            }
            grid.push(currentRow);
        }
    }

            // finds the grid cell under the pointer (also works for touch dragging)
    function cellFromEvent(e) {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        if (!el || !el.classList.contains('grid-cell')) return null;
        return { r: parseInt(el.dataset.row), c: parseInt(el.dataset.col) };
    }

    if (container) {
        container.addEventListener('pointerdown', (e) => {
            const pos = cellFromEvent(e);
            if (!pos) return;
            e.preventDefault();
            isMouseDown = true;
            const { r, c } = pos;

            // grab start/goal instead of drawing (never while an algorithm is running)
            if (startBtn && !startBtn.disabled) {
                if (r === startPos.r && c === startPos.c) { dragging = 'start'; clearVisualization(); return; }
                if (r === goalPos.r && c === goalPos.c) { dragging = 'goal'; clearVisualization(); return; }
            }
            handleCellInteraction(r, c);
        });

        container.addEventListener('pointermove', (e) => {
            if (!isMouseDown) return;
            const pos = cellFromEvent(e);
            if (!pos) return;
            if (dragging) moveMarker(dragging, pos.r, pos.c);
            else handleCellInteraction(pos.r, pos.c);
        });
    }

    function stopDrawing() {
        isMouseDown = false;
        dragging = null;
    }
    document.addEventListener('pointerup', stopDrawing);
    document.addEventListener('pointercancel', stopDrawing);

    // moves the start or goal marker to another tile
    function moveMarker(type, r, c) {
        const pos = (type === 'start') ? startPos : goalPos;
        const other = (type === 'start') ? goalPos : startPos;

        if (r === pos.r && c === pos.c) return;       // already there
        if (r === other.r && c === other.c) return;   // other marker is on this tile

        const oldCell = document.querySelector(`[data-row='${pos.r}'][data-col='${pos.c}']`);
        const newCell = document.querySelector(`[data-row='${r}'][data-col='${c}']`);
        if (!oldCell || !newCell) return;

        oldCell.classList.remove(type);
        newCell.classList.remove('wall', 'cost-5', 'visited', 'path');
        newCell.classList.add(type);

        grid[r][c] = TILE_DEFAULT; // start and goal tiles are always passable
        pos.r = r;
        pos.c = c;
    }

    function handleCellInteraction(r, c) {
        if ((r === startPos.r && c === startPos.c) || (r === goalPos.r && c === goalPos.c)) {
            return;
        }

        const cell = document.querySelector(`[data-row='${r}'][data-col='${c}']`);
        if (!cell) return;

        cell.classList.remove('wall', 'cost-5');
        //Again, for Wall Handling, see "TILE_..."
        if (currentTool === 'wall') {
        cell.classList.add('wall');
        grid[r][c] = TILE_WALL;
        } 
        else if (currentTool === 'cost-1') {
        grid[r][c] = TILE_DEFAULT;
        } 
        else if (currentTool === 'cost-5') {
        cell.classList.add('cost-5');
        grid[r][c] = TILE_HARD;
        }
    }

    if (resetBtn) {
        resetBtn.addEventListener('click', generateGrid);
    }

        // ---------- random walls & maze ----------
    const randomBtn = document.getElementById('random-btn');
    const mazeBtn = document.getElementById('maze-btn');

    function isMarker(r, c) {
        return (r === startPos.r && c === startPos.c) || (r === goalPos.r && c === goalPos.c);
    }

    // sets one tile (wall or passable) including its colour
    function setTile(r, c, value) {
        const cell = document.querySelector(`[data-row='${r}'][data-col='${c}']`);
        if (!cell) return;
        cell.classList.remove('wall', 'cost-5', 'visited', 'path');
        if (value === TILE_WALL) cell.classList.add('wall');
        grid[r][c] = value;
    }

    function generateRandomWalls() {
        if (startBtn && startBtn.disabled) return;   // not while an algorithm is running
        hideMessage();
        hideStats();
        generateGrid();

        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!isMarker(r, c) && Math.random() < 0.25) setTile(r, c, TILE_WALL);
            }
        }
    }

    function generateMaze() {
        if (startBtn && startBtn.disabled) return;   // not while an algorithm is running
        hideMessage();
        hideStats();

        // a maze only has passages on odd rows/columns, so move start and goal onto them
        const snap = v => (v % 2 === 1 ? v : Math.max(v - 1, 1));
        startPos.r = snap(startPos.r);
        startPos.c = snap(startPos.c);
        goalPos.r = snap(goalPos.r);
        goalPos.c = snap(goalPos.c);
        if (startPos.r === goalPos.r && startPos.c === goalPos.c) {
            startPos.r = 1;
            startPos.c = 1;
            goalPos.r = ROWS - 2;
            goalPos.c = COLS - 2;
        }

        generateGrid();

        // 1. everything is a wall
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!isMarker(r, c)) setTile(r, c, TILE_WALL);
            }
        }

        // 2. carve passages (randomized depth-first search, starting at the start tile)
        const seen = new Set([`${startPos.r},${startPos.c}`]);
        const stack = [[startPos.r, startPos.c]];
        const dirs = [[-2, 0], [2, 0], [0, -2], [0, 2]];

        while (stack.length > 0) {
            const [r, c] = stack[stack.length - 1];
            const options = dirs
                .map(([dr, dc]) => [r + dr, c + dc, dr / 2, dc / 2])
                .filter(([nr, nc]) => nr >= 1 && nr <= ROWS - 2 && nc >= 1 && nc <= COLS - 2 && !seen.has(`${nr},${nc}`));

            if (options.length === 0) { stack.pop(); continue; }

            const [nr, nc, hr, hc] = options[Math.floor(Math.random() * options.length)];
            setTile(r + hr, c + hc, TILE_DEFAULT);   // the wall between the two cells
            setTile(nr, nc, TILE_DEFAULT);
            seen.add(`${nr},${nc}`);
            stack.push([nr, nc]);
        }

        // 3. open a few extra walls, so there are loops and several possible routes
        for (let r = 1; r < ROWS - 1; r++) {
            for (let c = 1; c < COLS - 1; c++) {
                const betweenPassages = (r % 2) !== (c % 2);
                if (betweenPassages && grid[r][c] === TILE_WALL && Math.random() < 0.08) {
                    setTile(r, c, TILE_DEFAULT);
                }
            }
        }
    }
    if (randomBtn) randomBtn.addEventListener('click', generateRandomWalls);
    if (mazeBtn) mazeBtn.addEventListener('click', generateMaze);

        // ---------- grid size ----------
    const sizeSelect = document.getElementById('size-select');
    let currentSize = '15x25';

    if (sizeSelect) {
        sizeSelect.value = currentSize;   // browsers sometimes remember the old choice on reload

        sizeSelect.addEventListener('change', () => {
            if (startBtn && startBtn.disabled) {   // not while an algorithm is running
                sizeSelect.value = currentSize;
                return;
            }
            const [rows, cols] = sizeSelect.value.split('x').map(Number);
            currentSize = sizeSelect.value;
            ROWS = rows;
            COLS = cols;

            // start and goal go back to the middle row
            startPos.r = goalPos.r = Math.floor(ROWS / 2);
            startPos.c = 4;
            goalPos.c = COLS - 5;

            hideMessage();
            hideStats();
            generateGrid();
        });
    }

    // instantly generate grid
    generateGrid();

   // 8. start button handler
    if (startBtn) {
        startBtn.addEventListener('click', async () => {
              const apiAlgo = apiAlgoNames[algoKey] || algoKey.toUpperCase();

            const backendUrl = `${backendBase}/pathalgoMap?algo=${apiAlgo}`;

            startBtn.disabled = true;
            if (resetBtn) resetBtn.disabled = true;
            if (speedSlider) speedSlider.disabled = true;
            if (stopBtn) stopBtn.disabled = false;
            isCancelled = false;
            clearVisualization();
            hideMessage();
            hideStats();
            const payload = {
                MAP: grid,
                START: [startPos.c, startPos.r],
                GOAL: [goalPos.c, goalPos.r]
            };

            try {
                const response = await fetch(backendUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                // read response as text since backend sends JSON-string
                const responseText = await response.text();

                if (!response.ok) {
                    let msg = responseText;
                    try {
                        const parsed = JSON.parse(responseText);
                        if (typeof parsed === 'string') {
                            msg = parsed;
                        } else if (parsed && parsed.ERROR) {
                            // keep only the actual message, drop timestamp/file/line info
                            msg = parsed.ERROR.split('Threw an exception:').pop().trim();
                        }
                    } catch (_) {}
                    throw new Error(msg || `Server error: ${response.status}`);
                }

                const data = JSON.parse(responseText);

                const exploredCount = getExploredCells(data).length;
                const pathLength = data.PATH ? data.PATH.length : 0;
                showStats(data.TIME, exploredCount, pathLength);

                if (pathLength === 0) {
                    showMessage('No path found.');
                }

                if (data.PATH) {
                    await visualizeExploration(data);
                    await visualizePath(data.PATH);
                }

            } catch (error) {
                console.error("Connection-Error:", error);
                showMessage(error instanceof TypeError ? 'Server not reachable. Is the backend running?' : error.message);
            } finally {
                startBtn.disabled = false;
                if (resetBtn) resetBtn.disabled = false;
                if (speedSlider) speedSlider.disabled = false;
                if (stopBtn) stopBtn.disabled = true;
            }
        });
    }

    async function playSuccessPath(path) {
        for (let k = 0; k < path.length; k++) {
            if (isCancelled) return;

            const [c, r] = path[k];
            const cell = document.querySelector(`[data-row='${r}'][data-col='${c}']`);
            
            if (cell && !cell.classList.contains('start') && !cell.classList.contains('goal')) {
                cell.classList.add('path');
                playTone(300 + (k * 15));
            }

            await new Promise(resolve => setTimeout(resolve, Math.max(20, animationSpeed / 2)));
        }
    }

    async function visualizePath(path) {
        await playSuccessPath(path);
    }

        // removes colours of the previous run (walls, start and goal stay)
    function clearVisualization() {
        document.querySelectorAll('.grid-cell.visited, .grid-cell.path')
            .forEach(cell => cell.classList.remove('visited', 'path'));
    }

    // Backend 2D arrays are sometimes [row][col] (SEARCHMAP of BFS/DFS/BiBFS) and sometimes
    // transposed [col][row] (DISTANCE, SEARCHMAP of Bellman-Ford).
    // The grid is not square (ROWS != COLS), so the array length tells them apart.
    function getExploredCells(data) {
        const source = (data.SEARCHMAP && data.SEARCHMAP.length) ? data.SEARCHMAP : data.DISTANCE;
        if (!source || !source.length) return [];

        const transposed = source.length === COLS; // [col][row]
        const cells = [];
        for (let a = 0; a < source.length; a++) {
            for (let b = 0; b < source[a].length; b++) {
                const value = source[a][b];
                                // unexplored = -1 (BFS/DFS/BiBFS), INT_MAX = 2147483647 see src)
                // or uint64 max ~1.8e19 (see src)
                if (value < 0 || value >= 2147483647) continue;
                cells.push({ r: transposed ? b : a, c: transposed ? a : b, order: value });
            }
        }
        cells.sort((x, y) => x.order - y.order);
        return cells;
    }

    // colours explored tiles one by one (before the path is drawn) 
    async function visualizeExploration(data) {
        const cells = getExploredCells(data);
        const delay = Math.max(2, animationSpeed / 10);

        for (let k = 0; k < cells.length; k++) {
            if (isCancelled) return;

            const { r, c } = cells[k];
            const cell = document.querySelector(`[data-row='${r}'][data-col='${c}']`);
            if (cell && !cell.classList.contains('start') && !cell.classList.contains('goal')) {
                cell.classList.add('visited');
                if (k % 5 === 0) playTone(200 + k);
            }

            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
});