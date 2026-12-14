
/*
 * Copyright (C) 2026 MrHunor, siryanni
 * LICENSE: GNU General Public License v3 (GPLv3)
 */

document.addEventListener('DOMContentLoaded', () => {

    //URL parameters/algorithms

    const urlParams = new URLSearchParams(window.location.search);
    const algoKey1 = urlParams.get('algo1');
    const algoKey2 = urlParams.get('algo2');

    const backendBase = getBackendBase();

    const apiAlgoNames = {
        bfs: 'BFS',
        dfs: 'DFS',
        bibfs: 'BIBFS',
        dij: 'dijkstra',
        astar: 'ASTAR',
        greedy: 'GBFS',
        bf: 'bellman-ford'
    };

    const algoNames = {
        bfs: 'Breadth First Search',
        dfs: 'Depth First Search',
        dij: 'Dijkstra',
        astar: 'A*',
        bibfs: 'Bidirectional BFS',
        greedy: 'Greedy Best-First Search',
        bf: 'Bellman-Ford'
    };

    const algo1Name = algoNames[algoKey1] || 'Unknown Algorithm';
    const algo2Name = algoNames[algoKey2] || 'Unknown Algorithm';

    const setupGrid = document.getElementById('path-grid');
    const container1 = document.getElementById('path-grid-1');
    const container2 = document.getElementById('path-grid-2');

    const startBtn = document.getElementById('start-btn');
    const stopBtn = document.getElementById('stop-btn');
    const resetBtn = document.getElementById('reset-btn');
    const randomBtn = document.getElementById('random-btn');
    const mazeBtn = document.getElementById('maze-btn');

    const speedSlider = document.getElementById('speed-slider');
    const speedVal = document.getElementById('speed-val');
    const sizeSelect = document.getElementById('size-select');

    const messageBox = document.getElementById('path-message');

    // Algorithm labels
    document.getElementById('algo1-title').innerText = algo1Name;
    document.getElementById('algo2-title').innerText = algo2Name;
    document.getElementById('algo1-name-label').innerText = algo1Name;
    document.getElementById('algo2-name-label').innerText = algo2Name;

    document.getElementById('page-title').innerText =
        `AlgoSee - ${algo1Name} vs ${algo2Name}`;

    const TILE_WALL = -1;
    const TILE_DEFAULT = 1;
    const TILE_HARD = 5;

    let ROWS = 15;
    let COLS = 25;

    let currentSize = '15x25';
    let animationSpeed = 200;

    let grid = [];

    let startPos = { r: 7, c: 4 };
    let goalPos = { r: 7, c: 20 };

    let currentTool = 'wall';

    let isMouseDown = false;
    let dragging = null;

    let isCancelled = false;
    let isRunning = false;

    function showMessage(message) {
        messageBox.innerText = message;
        messageBox.hidden = false;
    }

    function hideMessage() {
        messageBox.hidden = true;
    }

    function showStats(index, data) {
        const time = document.getElementById(`time-val-${index}`);
        const visited = document.getElementById(`visited-val-${index}`);
        const path = document.getElementById(`path-val-${index}`);

        time.innerText = data.TIME !== undefined
            ? (data.TIME / 1_000_000).toFixed(2)
            : '-';

        visited.innerText = getExploredCells(data).length;

        path.innerText = data.PATH && data.PATH.length > 0
            ? data.PATH.length
            : 'none';
    }

    function resetStats() {
        [1, 2].forEach(index => {
            document.getElementById(`time-val-${index}`).innerText = '-';
            document.getElementById(`visited-val-${index}`).innerText = '-';
            document.getElementById(`path-val-${index}`).innerText = '-';
        });
    }

    let audioCtx = null;

    function playTone(frequency) {
        try {
            if (!audioCtx) {
                audioCtx = new (
                    window.AudioContext || window.webkitAudioContext
                )();
            }

            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);

            gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(
                0.0001,
                audioCtx.currentTime + 0.08
            );

            osc.connect(gain);
            gain.connect(audioCtx.destination);

            osc.start();
            osc.stop(audioCtx.currentTime + 0.08);
        } catch (error) {
            // Audio is optional; visualization must continue.
        }
    }

    function createCell(r, c, value) {
        const cell = document.createElement('div');

        cell.classList.add('grid-cell');
        cell.dataset.row = r;
        cell.dataset.col = c;

        if (r === startPos.r && c === startPos.c) {
            cell.classList.add('start');
        } else if (r === goalPos.r && c === goalPos.c) {
            cell.classList.add('goal');
        } else if (value === TILE_WALL) {
            cell.classList.add('wall');
        } else if (value === TILE_HARD) {
            cell.classList.add('cost-5');
        }

        return cell;
    }

    function generateGrid() {
        grid = [];

        for (let r = 0; r < ROWS; r++) {
            const row = [];

            for (let c = 0; c < COLS; c++) {
                row.push(TILE_DEFAULT);
            }

            grid.push(row);
        }

        renderSetupGrid();
        renderResultGrids();
        resetStats();
        hideMessage();
    }

    function renderSetupGrid() {
        setupGrid.innerHTML = '';
        setupGrid.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;

        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                setupGrid.appendChild(
                    createCell(r, c, grid[r][c])
                );
            }
        }
    }

    function renderResultGrid(container) {
        container.innerHTML = '';
        container.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;

        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                container.appendChild(
                    createCell(r, c, grid[r][c])
                );
            }
        }
    }

    function renderResultGrids() {
        renderResultGrid(container1);
        renderResultGrid(container2);
    }

    function getCellFromEvent(e) {
        const cell = e.target.closest('.grid-cell');

        if (!cell || !setupGrid.contains(cell)) {
            return null;
        }

        return {
            r: Number(cell.dataset.row),
            c: Number(cell.dataset.col)
        };
    }

    setupGrid.addEventListener('pointerdown', e => {
        if (isRunning) return;

        const pos = getCellFromEvent(e);
        if (!pos) return;

        e.preventDefault();

        isMouseDown = true;

        const { r, c } = pos;

        if (r === startPos.r && c === startPos.c) {
            dragging = 'start';
            return;
        }

        if (r === goalPos.r && c === goalPos.c) {
            dragging = 'goal';
            return;
        }

        handleCellInteraction(r, c);
    });

    setupGrid.addEventListener('pointermove', e => {
        if (!isMouseDown || isRunning) return;

        const pos = getCellFromEvent(e);
        if (!pos) return;

        if (dragging) {
            moveMarker(dragging, pos.r, pos.c);
        } else {
            handleCellInteraction(pos.r, pos.c);
        }
    });

    function stopDrawing() {
        isMouseDown = false;
        dragging = null;
    }

    document.addEventListener('pointerup', stopDrawing);
    document.addEventListener('pointercancel', stopDrawing);

    function moveMarker(type, r, c) {
        const pos = type === 'start' ? startPos : goalPos;
        const other = type === 'start' ? goalPos : startPos;

        if (r === other.r && c === other.c) return;

        pos.r = r;
        pos.c = c;

        grid[r][c] = TILE_DEFAULT;

        renderSetupGrid();
        clearResults();
    }

    function handleCellInteraction(r, c) {
        if (
            (r === startPos.r && c === startPos.c) ||
            (r === goalPos.r && c === goalPos.c)
        ) return;

        if (currentTool === 'wall') {
            grid[r][c] = TILE_WALL;
        } else if (currentTool === 'cost-1') {
            grid[r][c] = TILE_DEFAULT;
        } else if (currentTool === 'cost-5') {
            grid[r][c] = TILE_HARD;
        }

        renderSetupGrid();
        clearResults();
    }
    document.querySelectorAll('.tool-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (isRunning) return;

            document.querySelectorAll('.tool-btn').forEach(b => {
                b.classList.remove('active');
            });

            btn.classList.add('active');
            currentTool = btn.dataset.tool;
        });
    });

    function clearResults() {
        renderResultGrids();
        resetStats();
        hideMessage();
    }

    resetBtn.addEventListener('click', () => {
        if (isRunning) return;
        generateGrid();
    });

    function isMarker(r, c) {
        return (
            (r === startPos.r && c === startPos.c) ||
            (r === goalPos.r && c === goalPos.c)
        );
    }

    function generateRandomWalls() {
        if (isRunning) return;

        grid = Array.from(
            { length: ROWS },
            () => Array(COLS).fill(TILE_DEFAULT)
        );

        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!isMarker(r, c) && Math.random() < 0.25) {
                    grid[r][c] = TILE_WALL;
                }
            }
        }

        renderSetupGrid();
        clearResults();
    }

    randomBtn.addEventListener('click', generateRandomWalls);

    function generateMaze() {
        if (isRunning) return;

        const snap = v => (
            v % 2 === 1 ? v : Math.max(v - 1, 1)
        );

        startPos.r = snap(startPos.r);
        startPos.c = snap(startPos.c);
        goalPos.r = snap(goalPos.r);
        goalPos.c = snap(goalPos.c);

        if (
            startPos.r === goalPos.r &&
            startPos.c === goalPos.c
        ) {
            startPos = { r: 1, c: 1 };
            goalPos = { r: ROWS - 2, c: COLS - 2 };
        }

        grid = Array.from(
            { length: ROWS },
            () => Array(COLS).fill(TILE_WALL)
        );

        const seen = new Set([
            `${startPos.r},${startPos.c}`
        ]);

        const stack = [[startPos.r, startPos.c]];

        const dirs = [
            [-2, 0],
            [2, 0],
            [0, -2],
            [0, 2]
        ];

        while (stack.length > 0) {
            const [r, c] = stack[stack.length - 1];

            const options = dirs
                .map(([dr, dc]) => [
                    r + dr,
                    c + dc,
                    dr / 2,
                    dc / 2
                ])
                .filter(([nr, nc]) =>
                    nr >= 1 &&
                    nr <= ROWS - 2 &&
                    nc >= 1 &&
                    nc <= COLS - 2 &&
                    !seen.has(`${nr},${nc}`)
                );

            if (options.length === 0) {
                stack.pop();
                continue;
            }

            const [nr, nc, hr, hc] =
                options[Math.floor(Math.random() * options.length)];

            grid[r + hr][c + hc] = TILE_DEFAULT;
            grid[nr][nc] = TILE_DEFAULT;

            seen.add(`${nr},${nc}`);
            stack.push([nr, nc]);
        }

        // Open a few extra walls to create alternative routes
        for (let r = 1; r < ROWS - 1; r++) {
            for (let c = 1; c < COLS - 1; c++) {
                const betweenPassages = (r % 2) !== (c % 2);

                if (
                    betweenPassages &&
                    grid[r][c] === TILE_WALL &&
                    Math.random() < 0.08
                ) {
                    grid[r][c] = TILE_DEFAULT;
                }
            }
        }

        grid[startPos.r][startPos.c] = TILE_DEFAULT;
        grid[goalPos.r][goalPos.c] = TILE_DEFAULT;

        renderSetupGrid();
        clearResults();
    }

    mazeBtn.addEventListener('click', generateMaze);

    //Grid size 

    sizeSelect.addEventListener('change', () => {
        if (isRunning) {
            sizeSelect.value = currentSize;
            return;
        }

        currentSize = sizeSelect.value;

        [ROWS, COLS] = currentSize.split('x').map(Number);

        startPos = {
            r: Math.floor(ROWS / 2),
            c: 4
        };

        goalPos = {
            r: Math.floor(ROWS / 2),
            c: COLS - 5
        };

        generateGrid();
    });

    //Animspeed

    speedSlider.addEventListener('input', e => {
        animationSpeed = Number(e.target.value);
        speedVal.innerText = animationSpeed;
    });

    //backend

    async function fetchPathData(algoKey, map) {
        const apiAlgo = apiAlgoNames[algoKey];

        if (!apiAlgo) {
            throw new Error(`Unsupported algorithm: ${algoKey}`);
        }

        const backendUrl =
            `${backendBase}/pathalgoMap?algo=${apiAlgo}`;

        const payload = {
            MAP: map.map(row => [...row]),
            START: [startPos.c, startPos.r],
            GOAL: [goalPos.c, goalPos.r]
        };

        let response;

        try {
            response = await fetch(backendUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });
        } catch (error) {
            throw new Error(
                `${algoNames[algoKey]}: Server not reachable.`
            );
        }

        const responseText = await response.text();

        if (!response.ok) {
            let msg = responseText;

            try {
                const parsed = JSON.parse(responseText);

                if (typeof parsed === 'string') {
                    msg = parsed;
                } else if (parsed.ERROR) {
                    msg = parsed.ERROR
                        .split('Threw an exception:')
                        .pop()
                        .trim();
                }
            } catch (_) {}

            throw new Error(
                `${algoNames[algoKey]}: ${msg || response.status}`
            );
        }

        let data;

        try {
            data = JSON.parse(responseText);
        } catch (_) {
            throw new Error(
                `${algoNames[algoKey]}: Invalid server response.`
            );
        }

        if (data.ERROR || data.ERRORCODE) {
            throw new Error(
                `${algoNames[algoKey]}: ${data.ERROR || 'Algorithm error'}`
            );
        }

        return data;
    }

    function getExploredCells(data) {
        const source =
            data.SEARCHMAP && data.SEARCHMAP.length
                ? data.SEARCHMAP
                : data.DISTANCE;

        if (!source || !source.length) return [];

        const transposed = source.length === COLS;
        const cells = [];

        for (let a = 0; a < source.length; a++) {
            for (let b = 0; b < source[a].length; b++) {
                const value = source[a][b];

                if (
                    value < 0 ||
                    value >= 2147483647
                ) continue;

                cells.push({
                    r: transposed ? b : a,
                    c: transposed ? a : b,
                    order: value
                });
            }
        }

        cells.sort((a, b) => a.order - b.order);

        return cells;
    }

    //visualization

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async function visualizeExploration(container, data) {
        const cells = getExploredCells(data);
        const delay = Math.max(2, animationSpeed / 10);

        for (let i = 0; i < cells.length; i++) {
            if (isCancelled) return;

            const { r, c } = cells[i];

            const cell = container.querySelector(
                `[data-row="${r}"][data-col="${c}"]`
            );

            if (
                cell &&
                !cell.classList.contains('start') &&
                !cell.classList.contains('goal')
            ) {
                cell.classList.add('visited');

                if (i % 5 === 0) {
                    playTone(200 + i);
                }
            }

            await sleep(delay);
        }
    }

    async function visualizePath(container, path) {
        if (!path) return;

        for (let i = 0; i < path.length; i++) {
            if (isCancelled) return;

            const [c, r] = path[i];

            const cell = container.querySelector(
                `[data-row="${r}"][data-col="${c}"]`
            );

            if (
                cell &&
                !cell.classList.contains('start') &&
                !cell.classList.contains('goal')
            ) {
                cell.classList.add('path');
                playTone(300 + i * 15);
            }

            await sleep(Math.max(20, animationSpeed / 2));
        }
    }

    async function visualizeAlgorithm(container, data) {
        await visualizeExploration(container, data);

        if (!isCancelled && data.PATH && data.PATH.length > 0) {
            await visualizePath(container, data.PATH);
        }
    }

    startBtn.addEventListener('click', async () => {
        if (isRunning) return;

        if (
            !algoKey1 ||
            !algoKey2 ||
            !apiAlgoNames[algoKey1] ||
            !apiAlgoNames[algoKey2]
        ) {
            showMessage('Invalid algorithm selection.');
            return;
        }

        if (algoKey1 === algoKey2) {
            showMessage('Please select two different algorithms.');
            return;
        }

        isRunning = true;
        isCancelled = false;

        startBtn.disabled = true;
        stopBtn.disabled = false;
        resetBtn.disabled = true;
        randomBtn.disabled = true;
        mazeBtn.disabled = true;
        sizeSelect.disabled = true;
        speedSlider.disabled = true;

        resetStats();
        hideMessage();

        // Both result grids receive the same initial map.
        renderResultGrids();

        const sharedMap = grid.map(row => [...row]);

        try {
            // Send both requests simultaneously.
            const [data1, data2] = await Promise.all([
                fetchPathData(algoKey1, sharedMap),
                fetchPathData(algoKey2, sharedMap)
            ]);

            showStats(1, data1);
            showStats(2, data2);

            if (isCancelled) return;

            // Animate both algorithms independently and simultaneously.
            await Promise.all([
                visualizeAlgorithm(container1, data1),
                visualizeAlgorithm(container2, data2)
            ]);

            if (!isCancelled) {
                const noPath1 = !data1.PATH || data1.PATH.length === 0;
                const noPath2 = !data2.PATH || data2.PATH.length === 0;

                if (noPath1 && noPath2) {
                    showMessage('Neither algorithm found a path.');
                } else if (noPath1) {
                    showMessage(`${algo1Name} could not find a path.`);
                } else if (noPath2) {
                    showMessage(`${algo2Name} could not find a path.`);
                }
            }

        } catch (error) {
            console.error('Comparison error:', error);
            showMessage(error.message);

        } finally {
            isRunning = false;

            startBtn.disabled = false;
            stopBtn.disabled = true;
            resetBtn.disabled = false;
            randomBtn.disabled = false;
            mazeBtn.disabled = false;
            sizeSelect.disabled = false;
            speedSlider.disabled = false;
        }
    });

    stopBtn.addEventListener('click', () => {
        isCancelled = true;
        stopBtn.disabled = true;
    });

    generateGrid();

    stopBtn.disabled = true;

});
