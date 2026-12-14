/*
 * Copyright (C) 2026 MrHunor, siryanni
 * LICENSE:GNU General Public License v3 (GPLv3)
 */
// read URL-parameters (choose backend function+information displayed)
const urlParams = new URLSearchParams(window.location.search);
const algoKey = urlParams.get('algo') || 'selection';

const backendBase = getBackendBase();

// adjust title 
const algoNames = {
    bogo: "BogoSort",
    miracle: "MiracleSort",
    selection: "SelectionSort",
    merge: "MergeSort",
    bubble: "BubbleSort",
    counting: "CountingSort",
    quick: "QuickSort",
    heap: "HeapSort",
    cycle: "CycleSort",
    radix: "RadixSort",
    intro: "IntroSort"
};
document.getElementById('algo-title').innerText = algoNames[algoKey] || "Visualization";

const container = document.getElementById('array-container');
const startBtn = document.getElementById('start-btn');
const resetBtn = document.getElementById('reset-btn');
const sizeSlider = document.getElementById('array-size-slider');
const sizeValSpan = document.getElementById('size-val');

// speed&stop logic
const speedSlider = document.getElementById('speed-slider');
const speedValSpan = document.getElementById('speed-val');
const stopBtn = document.getElementById('stop-btn');

let animationSpeed = 200;
let isCancelled = false;
const BATCH_SIZE = 50;
//---------------------------------------
//webaudio api 
let audioCtx = null;

function playTone(frequency) {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.type = 'sine'; // sinussound
    osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);

    // regulate noise: soften after 80ms
    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.08);

    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.08);
}
// --------------------------------------------------------

// speed listener
if (speedSlider) {
    speedSlider.addEventListener('input', (e) => {
        animationSpeed = parseInt(e.target.value);
        speedValSpan.innerText = animationSpeed;
    });
}

// stop listener
stopBtn.addEventListener('click', () => {
    isCancelled = true;
});

let array = [];
let arraySize = 15;

// bogo-limiter
if (algoKey === 'bogo') {
    arraySize = 10;
    if (sizeSlider) {
        sizeSlider.max = 10;
        sizeSlider.value = 10;
    }
} else {
    if (sizeSlider) {
        sizeSlider.max = 140; // default max size
        sizeSlider.value = 15;
    }
}

if (sizeValSpan) {
    sizeValSpan.innerText = sizeSlider ? sizeSlider.value : arraySize;
}

// slider listener
if (sizeSlider) {
    sizeSlider.addEventListener('input', (e) => {
        let val = parseInt(e.target.value);
        
        //security check (incase of devtool mani)
        if (algoKey === 'bogo' && val > 10) {
            val = 10;
            sizeSlider.value = 10;
        }

        arraySize = val;
        sizeValSpan.innerText = val;
        generateArray();
    });
}

// init an array asap 
generateArray();

// -------------------------------------------------------------
// generate random array and draw bars
function generateArray() {
    container.innerHTML = '';
    array = [];
    
    // dynamic width too correctly fit up to 50b
    const gap = arraySize > 25 ? 4 : 8;
    container.style.gap = `${gap}px`;

    for (let i = 0; i < arraySize; i++) {
        const value = Math.floor(Math.random() * 90) + 10;
        array.push(value);

        const bar = document.createElement('div');
        bar.classList.add('array-bar');
        
        // overflow prot
        const calculatedWidth = Math.max(8, Math.floor(700 / arraySize) - gap);
        bar.style.width = `${calculatedWidth}px`;
        bar.style.height = `${value * 3}px`;
        
        // hide size-text and 20 ar
        if (arraySize <= 20) {
            bar.innerText = value;
        } else {
            bar.style.fontSize = '0.6rem';
            bar.paddingBottom = '2px';
        }

        container.appendChild(bar);
    }
}

//new array listener
resetBtn.addEventListener('click', generateArray);

//--------------------------------------
// --- New functions for streaming ---

// gen func MOVES
async function* movesGenerator(moves) {
    for (let i = 0; i < moves.length; i += BATCH_SIZE) {
        const batch = moves.slice(i, i + BATCH_SIZE);
        yield batch;
        await new Promise(resolve => setTimeout(resolve, 0));
    }
}

// gen func TRIES (BogoSort)
async function* triesGenerator(tries) {
    for (let i = 0; i < tries.length; i += BATCH_SIZE) {
        const batch = tries.slice(i, i + BATCH_SIZE);
        yield batch;
        await new Promise(resolve => setTimeout(resolve, 0));
    }
}

// gen func MERGE
async function* mergeGenerator(mergeSteps) {
    for (let i = 0; i < mergeSteps.length; i += BATCH_SIZE) {
        const batch = mergeSteps.slice(i, i + BATCH_SIZE);
        yield batch;
        await new Promise(resolve => setTimeout(resolve, 0));
    }
}

// gen func COUNTING
async function* countingGenerator(sortedArray) {
    for (let i = 0; i < sortedArray.length; i += BATCH_SIZE) {
        const batch = sortedArray.slice(i, i + BATCH_SIZE);
        yield batch;
        await new Promise(resolve => setTimeout(resolve, 0));
    }
}
//------------------------------------------------------
// MOVES anim
async function visualizeMovesBatch(movesBatch, speed) {
    const bars = container.children;
    for (const [i, j] of movesBatch) {
        if (isCancelled) { generateArray(); return; }
        if (!bars[i] || !bars[j]) continue;

        bars[i].style.backgroundColor = '#ef4444';
        bars[j].style.backgroundColor = '#ef4444';
        playTone(150 + (array[i] * 6));

        let tempHeight = bars[i].style.height;
        let tempText = bars[i].innerText;
        let tempValue = array[i];

        bars[i].style.height = bars[j].style.height;
        bars[i].innerText = bars[j].innerText;
        bars[j].style.height = tempHeight;
        bars[j].innerText = tempText;
        array[i] = array[j];
        array[j] = tempValue;

        await new Promise(resolve => setTimeout(resolve, speed));
        bars[i].style.backgroundColor = '#3b82f6';
        bars[j].style.backgroundColor = '#3b82f6';
    }
}

// TRIES (BogoSort) anim
async function visualizeTriesBatch(triesBatch, speed) {
    const bars = container.children;
    for (const currentTry of triesBatch) {
        if (isCancelled) { generateArray(); return; }
        for (let i = 0; i < currentTry.length; i++) {
            if (!bars[i]) continue;
            const val = currentTry[i];
            bars[i].style.height = `${val * 3}px`;
            if (arraySize <= 20) { bars[i].innerText = val; }
            bars[i].style.backgroundColor = '#3b82f6';
        }
        array = [...currentTry];
        if (currentTry.length > 0) { playTone(150 + (currentTry[0] * 6)); }
        await new Promise(resolve => setTimeout(resolve, speed));
    }
}

// MERGE anim
async function visualizeMergeBatch(mergeBatch, speed) {
    const bars = container.children;
    for (const mergeStep of mergeBatch) {
        if (isCancelled) { generateArray(); return; }
        const result = mergeStep[2];//
        for (let i = 0; i < result.length; i++) {
            if (!bars[i]) continue;
            const val = result[i];
            bars[i].style.height = `${val * 3}px`;
            if (arraySize <= 20) { bars[i].innerText = val; }
            bars[i].style.backgroundColor = '#3b82f6';
        }
        array = [...result];
        if (result.length > 0) { playTone(150 + (result[0] * 6)); }
        await new Promise(resolve => setTimeout(resolve, speed));
    }
}

//COUNTING anim
async function visualizeCountingBatch(countingBatch, speed) {
    const bars = container.children;
    for (let idx = 0; idx < countingBatch.length; idx++) {
        if (isCancelled) { generateArray(); return; }
        const val = countingBatch[idx];
        if (!bars[idx]) continue;

        bars[idx].style.backgroundColor = '#ef4444';
        await new Promise(resolve => setTimeout(resolve, speed / 2));

        bars[idx].style.height = `${val * 3}px`;
        if (arraySize <= 20) { bars[idx].innerText = val; }
        array[idx] = val;
        playTone(150 + (val * 6));
        bars[idx].style.backgroundColor = '#22c55e';
        await new Promise(resolve => setTimeout(resolve, speed / 2));
    }
}
//------------------------------------------------------
//Start-button (!!!)
//run asap 
startBtn.addEventListener('click', async () => {
    if (algoKey === 'bogo' && array.length > 10) {
        showNotice("Bogo is capped at 10 Arrays (our server's boutta blow)");
        return;
    }

    const backendUrl = getAlgoApiUrl(algoKey);

    startBtn.disabled = true;
    resetBtn.disabled = true;
    if (sizeSlider) sizeSlider.disabled = true;
    if (speedSlider) speedSlider.disabled = true;
    stopBtn.disabled = false;
    isCancelled = false;

    try {
        const response = await fetch(backendUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: array })
        });

              const responseText = await response.text();
        if (!response.ok) {
            let msg = responseText;
            try {
                const parsed = JSON.parse(responseText);
                if (typeof parsed === 'string') msg = parsed;
            } catch (_) {}
            throw new Error(msg || `server-error: ${response.status}`);
        }



        // --- parse NDJSON line by line and put together ---
        const lines = responseText.split('\n').filter(line => line.trim() !== '');
        let aggregatedData = {
            TRIES: [],
            "MERGED (LEFT,RIGHT,RESULT)": [],
            SORTED: [],
            MOVES: [],
            SWAPED: []
        };
        let lastRecord = null;

        for (const line of lines) {
            const record = JSON.parse(line);
            lastRecord = record;

            if (record.TIME !== undefined) aggregatedData.TIME = record.TIME;
            if (record.TRIES) aggregatedData.TRIES.push(...record.TRIES);
            if (record["MERGED (LEFT,RIGHT,RESULT)"]) aggregatedData["MERGED (LEFT,RIGHT,RESULT)"].push(...record["MERGED (LEFT,RIGHT,RESULT)"]);
            if (record.SORTED) aggregatedData.SORTED.push(...record.SORTED);
            if (record.MOVES) aggregatedData.MOVES.push(...record.MOVES);
            if (record.SWAPED) aggregatedData.SWAPED.push(...record.SWAPED);
        }

        // check if last dataset contains error code
        if (lastRecord && lastRecord.ERRORCODE) {
            throw new Error(`Worker-Fehler: ${lastRecord.ERRORCODE}`);
        }

        const data = aggregatedData;
        // ---------------------------------------------------
        if (data.TIME !== undefined) {
            const timeMs = (data.TIME / 1_000_000).toFixed(2);
            document.getElementById('time-val').innerText = timeMs;
        }

        // dynamic speed
        let dynamicSpeed;
        let generator;
        let processBatchFn;

        if (algoKey === 'bogo') {
            const steps = data.TRIES.length;
            dynamicSpeed = Math.max(5, Math.floor((animationSpeed * 20) / steps));
            generator = triesGenerator(data.TRIES);
            processBatchFn = visualizeTriesBatch;
        } else if (algoKey === 'merge') {
            const steps = data["MERGED (LEFT,RIGHT,RESULT)"].length;
            dynamicSpeed = Math.max(5, Math.floor((animationSpeed * 50) / steps));
            generator = mergeGenerator(data["MERGED (LEFT,RIGHT,RESULT)"]);
            processBatchFn = visualizeMergeBatch;
        } else if (algoKey === 'counting') {
            const steps = data.SORTED.length;
            dynamicSpeed = Math.max(5, Math.floor((animationSpeed * 10) / steps));
            generator = countingGenerator(data.SORTED);
            processBatchFn = visualizeCountingBatch;
        } else if (algoKey === 'cycle') {
            const steps = data.SWAPED.length;
            dynamicSpeed = steps > 0 ? Math.max(5, Math.floor((animationSpeed * 20) / steps)) : animationSpeed;
            await visualizeCycle(data.SWAPED, dynamicSpeed);
            return;
        } else {
            const steps = data.MOVES.length;
            dynamicSpeed = steps > 0 ? Math.max(5, Math.floor((animationSpeed * 20) / steps)) : animationSpeed;
            generator = movesGenerator(data.MOVES);
            processBatchFn = visualizeMovesBatch;
        }

        // batch processing
        for await (const batch of generator) {
            if (isCancelled) {
                generateArray();
                break;
            }
            await processBatchFn(batch, dynamicSpeed);
        }

        // success wave 
        if (!isCancelled) {
            await playSuccessWave();
        }

    } catch (error) {
        console.error("Connection-Error:", error);
        showNotice(error.message);
    } finally {
        startBtn.disabled = false;
        resetBtn.disabled = false;
        if (sizeSlider) sizeSlider.disabled = false;
        if (speedSlider) speedSlider.disabled = false;
        stopBtn.disabled = true;
    }
});

// wave-green function 
async function playSuccessWave() {
    const bars = container.children;

    for (let i = 0; i < bars.length; i++) {
        if (isCancelled) return;

        // turn single bar green
        bars[i].style.backgroundColor = '#22c55e';
        
        //audio wave
        playTone(200 + (i * 40));  //audio que if done

        // wait for short interval 
        await new Promise(resolve => setTimeout(resolve, Math.max(20, animationSpeed / 3)));
    }
}

// animation of MOVES
async function visualizeMoves(moves, speed) {
    const bars = container.children;

    for (let k = 0; k < moves.length; k++) {
        // cancel check via stop button
        if (isCancelled) {
            generateArray(); 
            return;
        }

        const [i, j] = moves[k];

        // sec-check incase of indizes out of array
        if (!bars[i] || !bars[j]) continue;

        bars[i].style.backgroundColor = '#ef4444';
        bars[j].style.backgroundColor = '#ef4444';

        //play sinus for every sort 
        playTone(150 + (array[i] * 6));  //tone
        
        let tempHeight = bars[i].style.height;
        let tempText = bars[i].innerText;
        let tempValue = array[i];

        bars[i].style.height = bars[j].style.height;
        bars[i].innerText = bars[j].innerText;

        bars[j].style.height = tempHeight;
        bars[j].innerText = tempText;

        array[i] = array[j];
        array[j] = tempValue;

        // dynamic speed
        await new Promise(resolve => setTimeout(resolve, speed));

        bars[i].style.backgroundColor = '#3b82f6';
        bars[j].style.backgroundColor = '#3b82f6';
    }

    if (!isCancelled) {
        await playSuccessWave();
    }
}

// animation of TRIES (specifically for bogo)
async function visualizeTries(tries, speed) {
    const bars = container.children;

    for (let k = 0; k < tries.length; k++) {
        // again, cancel check via stop button
        if (isCancelled) {
            generateArray(); 
            return;
        }
        const currentTry = tries[k];

        for (let i = 0; i < currentTry.length; i++) {
            if (!bars[i]) continue;

            const val = currentTry[i];
            bars[i].style.height = `${val * 3}px`;
            
            if (arraySize <= 20) {
                bars[i].innerText = val;
            }
            
            bars[i].style.backgroundColor = '#3b82f6';
        }
           
        if (currentTry.length > 0) {
            playTone(150 + (currentTry[0] * 6)); //tone
        }
    
        array = [...currentTry];

        await new Promise(resolve => setTimeout(resolve, speed));
    }
        
    // green marking (only if not cancelled)
    if (!isCancelled) {
        await playSuccessWave();
    }
}

//MergeSort animation
async function visualizeMerge(mergeSteps, speed) {
    const bars = container.children;

    for (let k = 0; k < mergeSteps.length; k++) {
        if (isCancelled) {
            generateArray();
            return;
        }

        // mergeSteps[k] includes [left, right, result]
        const result = mergeSteps[k][2];

        for (let i = 0; i < result.length; i++) {
            if (!bars[i]) continue;

            const val = result[i];
            bars[i].style.height = `${val * 3}px`;
            if (arraySize <= 20) {
                bars[i].innerText = val;
            }
            bars[i].style.backgroundColor = '#3b82f6';
        }

        if (result.length > 0) {
            playTone(150 + (result[0] * 6)); //tone
        }

        array = [...result];
        await new Promise(resolve => setTimeout(resolve, speed));
    }

    if (!isCancelled) {
        await playSuccessWave();
    }
}

// CountingSort Animation
async function visualizeCounting(sortedArray, speed) {
    const bars = container.children;

    for (let i = 0; i < sortedArray.length; i++) {
        if (isCancelled) {
            generateArray();
            return;
        }

        if (!bars[i]) continue;

        const val = sortedArray[i];
        
        // mark Bar red
        bars[i].style.backgroundColor = '#ef4444';
        await new Promise(resolve => setTimeout(resolve, speed / 2));

        // height and numb
        bars[i].style.height = `${val * 3}px`;
        if (arraySize <= 20) {
            bars[i].innerText = val;
        }
        array[i] = val;

        playTone(150 + (val * 6));

        // set green
        bars[i].style.backgroundColor = '#22c55e';
        await new Promise(resolve => setTimeout(resolve, speed / 2));
    }

    if (!isCancelled) {
        await playSuccessWave();
    }
}

// CycleSort Animation (reads SWAPED)
async function visualizeCycle(moves, speed) {
    const bars = container.children;
    for (let k = 0; k < moves.length; k++) {
        if (isCancelled) { generateArray(); return; }

        const move = Array.isArray(moves[k]) ? moves[k] : Object.values(moves[k]);
        const [value, position] = move;

        if (!bars[position]) continue;

        bars[position].style.backgroundColor = '#ef4444';
        playTone(150 + (value * 6));
        bars[position].style.height = `${value * 3}px`;  
        if (arraySize <= 20) bars[position].innerText = value;
        array[position] = value;

        await new Promise(resolve => setTimeout(resolve, speed));
        bars[position].style.backgroundColor = '#3b82f6';
    }
    if (!isCancelled) await playSuccessWave();
}

//610ll lol XD