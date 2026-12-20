/* ========================================================================= */
/* RayneTools 1.1 - ExtendScript Host Engine (Pure ECMAScript 3)             */
/* Built specifically for Adobe After Effects ExtendScript Runtime           */
/* ========================================================================= */


/* --- Source: src/main/lib/utils.ts --- */
// ExtendScript utility library for RayneTools 1.1
// Lightweight ES3 JSON serializer / deserializer for ExtendScript
var jsonHelper = {
    stringify: function (obj) {
        if (typeof JSON !== 'undefined' && JSON.stringify) {
            try {
                return JSON.stringify(obj);
            }
            catch (e) {
                // fallback
            }
        }
        return jsonHelper._serialize(obj);
    },
    parse: function (str) {
        if (typeof JSON !== 'undefined' && JSON.parse) {
            try {
                return JSON.parse(str);
            }
            catch (e) {
                // fallback
            }
        }
        // Safe eval inside ExtendScript
        return eval('(' + str + ')');
    },
    _escapeStr: function (s) {
        return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t') + '"';
    },
    _serialize: function (val) {
        if (val === null)
            return 'null';
        if (val === undefined)
            return 'undefined';
        var type = typeof val;
        if (type === 'number' || type === 'boolean')
            return String(val);
        if (type === 'string') {
            return jsonHelper._escapeStr(val);
        }
        if (val instanceof Array) {
            var arrItems = [];
            for (var i = 0; i < val.length; i++) {
                arrItems.push(jsonHelper._serialize(val[i]));
            }
            return '[' + arrItems.join(',') + ']';
        }
        if (type === 'object') {
            var objItems = [];
            for (var k in val) {
                if (Object.prototype.hasOwnProperty.call(val, k)) {
                    objItems.push(jsonHelper._escapeStr(String(k)) + ':' + jsonHelper._serialize(val[k]));
                }
            }
            return '{' + objItems.join(',') + '}';
        }
        return '""';
    }
};
/**
 * Helper to reliably identify CompItem across all AE versions
 */
function isCompItem(item) {
    if (!item)
        return false;
    if (typeof CompItem !== 'undefined' && item instanceof CompItem)
        return true;
    if (item.typeName === 'Composition' || item.typeName === 'Comp')
        return true;
    if (item.numLayers !== undefined && item.layers !== undefined && item.frameRate !== undefined)
        return true;
    return false;
}
/**
 * Returns the currently active or currently viewed CompItem
 */
function getActiveComp() {
    if (!app.project)
        return null;
    // 1. Direct activeItem check
    var item = app.project.activeItem;
    if (isCompItem(item)) {
        return item;
    }
    // 2. Check if user has layers selected in any comp currently in timeline
    for (var j = 1; j <= app.project.numItems; j++) {
        var testComp = app.project.item(j);
        if (isCompItem(testComp)) {
            try {
                var comp = testComp;
                if (comp.selectedLayers && comp.selectedLayers.length > 0) {
                    return comp;
                }
            }
            catch (e) {
                // ignore
            }
        }
    }
    // 3. Check selected items in project panel
    if (app.project.selection && app.project.selection.length > 0) {
        for (var s = 0; s < app.project.selection.length; s++) {
            var selItem = app.project.selection[s];
            if (isCompItem(selItem)) {
                return selItem;
            }
        }
    }
    // 4. Fallback to first available CompItem in project
    for (var k = 1; k <= app.project.numItems; k++) {
        var cItm = app.project.item(k);
        if (isCompItem(cItm)) {
            return cItm;
        }
    }
    return null;
}
/**
 * Safely executes an operation within an After Effects Undo Group
 */
function runWithUndo(undoName, operation) {
    var comp = getActiveComp();
    if (!comp) {
        return {
            success: false,
            error: 'No active composition found. Please open or select a composition.'
        };
    }
    app.beginUndoGroup('RayneTools: ' + undoName);
    try {
        var result = operation(comp);
        app.endUndoGroup();
        return {
            success: true,
            data: result
        };
    }
    catch (err) {
        app.endUndoGroup();
        return {
            success: false,
            error: err && err.message ? err.message : String(err)
        };
    }
}
/**
 * Format duration in seconds into MM:SS:FF or SS.FF
 */
function formatTimeCode(seconds, fps) {
    var totalFrames = Math.floor(seconds * fps);
    var frames = totalFrames % Math.floor(fps);
    var totalSecs = Math.floor(seconds);
    var mins = Math.floor(totalSecs / 60);
    var secs = totalSecs % 60;
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return pad(mins) + ':' + pad(secs) + ':' + pad(frames);
}
/**
 * Extract live comp info for the UI status badge
 */
function getCompInfoData() {
    var comp = getActiveComp();
    if (!comp) {
        return {
            hasActiveComp: false,
            name: 'No Active Comp',
            width: 0,
            height: 0,
            frameRate: 0,
            duration: 0,
            durationFormatted: '00:00:00',
            numLayers: 0,
            selectedLayersCount: 0
        };
    }
    return {
        hasActiveComp: true,
        name: comp.name,
        width: comp.width,
        height: comp.height,
        frameRate: Math.round(comp.frameRate * 100) / 100,
        duration: comp.duration,
        durationFormatted: formatTimeCode(comp.duration, comp.frameRate),
        numLayers: comp.numLayers,
        selectedLayersCount: comp.selectedLayers ? comp.selectedLayers.length : 0
    };
}

/* --- Source: src/main/lib/layers.ts --- */
// Layers automation library for RayneTools 1.1
/**
 * 1. createPerClipAdjustmentLayers()
 * Loops over comp.selectedLayers.
 * For each selected layer:
 *  - Creates a solid adjustment layer placed immediately above it (adj.moveBefore(layer))
 *  - Sets adj.adjustmentLayer = true
 *  - Matches adj.inPoint = layer.inPoint and adj.outPoint = layer.outPoint, startTime = layer.startTime
 *  - Sets name: ${layer.name} [Adj]
 */
function createPerClipAdjustmentLayers() {
    return runWithUndo('Per-Clip Adjustment Layers', function (comp) {
        var selected = comp.selectedLayers;
        if (!selected || selected.length === 0) {
            // If none selected, create a single comp-length adjustment layer
            var singleAdj = comp.layers.addSolid([1, 1, 1], 'Adjustment Layer', comp.width, comp.height, comp.pixelAspect, comp.duration);
            singleAdj.adjustmentLayer = true;
            singleAdj.moveToBeginning();
            return { count: 1, message: 'Created comp-wide Adjustment Layer (no layers were selected).' };
        }
        var createdCount = 0;
        // Create a copy of the selected layers array
        var layersToProcess = [];
        for (var i = 0; i < selected.length; i++) {
            layersToProcess.push(selected[i]);
        }
        for (var j = 0; j < layersToProcess.length; j++) {
            var targetLayer = layersToProcess[j];
            var adjName = targetLayer.name + ' [Adj]';
            var adjLayer = comp.layers.addSolid([1, 1, 1], adjName, comp.width, comp.height, comp.pixelAspect, comp.duration);
            adjLayer.adjustmentLayer = true;
            adjLayer.startTime = targetLayer.startTime;
            adjLayer.inPoint = targetLayer.inPoint;
            adjLayer.outPoint = targetLayer.outPoint;
            adjLayer.moveBefore(targetLayer);
            createdCount++;
        }
        return {
            count: createdCount,
            message: 'Created ' + createdCount + ' per-clip adjustment layer(s).'
        };
    });
}
/**
 * 2. precomposeSeparately()
 * For each layer in comp.selectedLayers:
 *  - Stores layer's index, inPoint, outPoint, startTime
 *  - Runs comp.layers.precompose([layer.index], layer.name + " [Precomp]", true)
 */
function precomposeSeparately() {
    return runWithUndo('Precompose Separately', function (comp) {
        var selected = comp.selectedLayers;
        if (!selected || selected.length === 0) {
            throw new Error('Please select at least one layer to precompose separately.');
        }
        // Collect layers first. To prevent index mutation conflicts when precomposing,
        // we process layers in descending order of their current index.
        var layersList = [];
        for (var i = 0; i < selected.length; i++) {
            layersList.push(selected[i]);
        }
        // Sort descending by index
        layersList.sort(function (a, b) {
            return b.index - a.index;
        });
        var precompCount = 0;
        for (var k = 0; k < layersList.length; k++) {
            var lyr = layersList[k];
            var precompName = lyr.name + ' [Precomp]';
            var precompItem = comp.layers.precompose([lyr.index], precompName, true);
            precompCount++;
        }
        return {
            count: precompCount,
            message: 'Successfully precomposed ' + precompCount + ' layer(s) separately.'
        };
    });
}
/**
 * 3. createNullController(parentSelected: boolean)
 * Spawns a null layer at comp center with duration matching composition.
 * If parentSelected is true, loops through selected layers and assigns layer.parent = nullLayer.
 */
function createNullController(parentSelected) {
    var actionName = parentSelected ? 'Null Controller (Parented)' : 'Null Controller';
    return runWithUndo(actionName, function (comp) {
        var selected = comp.selectedLayers;
        var layersToParent = [];
        if (selected && selected.length > 0) {
            for (var i = 0; i < selected.length; i++) {
                layersToParent.push(selected[i]);
            }
        }
        var nullLayer = comp.layers.addNull(comp.duration);
        nullLayer.name = parentSelected ? 'Null [Controller]' : 'Null Controller';
        nullLayer.startTime = 0;
        nullLayer.inPoint = 0;
        nullLayer.outPoint = comp.duration;
        // Center null in comp
        try {
            var posProp = nullLayer.property('ADBE Transform Group').property('ADBE Position');
            if (posProp) {
                if (nullLayer.threeDLayer) {
                    posProp.setValue([comp.width / 2, comp.height / 2, 0]);
                }
                else {
                    posProp.setValue([comp.width / 2, comp.height / 2]);
                }
            }
        }
        catch (e) {
            // continue
        }
        nullLayer.moveToBeginning();
        var parentedCount = 0;
        if (parentSelected && layersToParent.length > 0) {
            for (var j = 0; j < layersToParent.length; j++) {
                var targetLyr = layersToParent[j];
                if (targetLyr.index !== nullLayer.index) {
                    try {
                        targetLyr.parent = nullLayer;
                        parentedCount++;
                    }
                    catch (e) {
                        // ignore if layer can't be parented (e.g. cycle)
                    }
                }
            }
        }
        return {
            parentedCount: parentedCount,
            message: parentSelected && parentedCount > 0
                ? 'Spawned Null Controller & parented ' + parentedCount + ' selected layer(s).'
                : 'Spawned Null Controller at comp center.'
        };
    });
}
/**
 * Quick 3D Camera + Controller rig spawner
 */
function createCameraRig() {
    return runWithUndo('Camera 3D Rig', function (comp) {
        var camNull = comp.layers.addNull(comp.duration);
        camNull.name = 'Camera [Control 3D]';
        camNull.threeDLayer = true;
        var posProp = camNull.property('ADBE Transform Group').property('ADBE Position');
        if (posProp) {
            posProp.setValue([comp.width / 2, comp.height / 2, 0]);
        }
        var camera = comp.layers.addCamera('3D Master Camera', [comp.width / 2, comp.height / 2]);
        camera.parent = camNull;
        camNull.moveToBeginning();
        return {
            message: 'Created 3D Master Camera and parented to 3D Controller Null.'
        };
    });
}
/**
 * Quick Solid spawner
 */
function createQuickSolid(color, name) {
    return runWithUndo('Create Solid', function (comp) {
        var solidColor = color || [0.08, 0.08, 0.1];
        var solidName = name || 'BG Solid';
        var solid = comp.layers.addSolid(solidColor, solidName, comp.width, comp.height, comp.pixelAspect, comp.duration);
        solid.moveToEnd();
        return {
            message: 'Created solid layer: ' + solidName
        };
    });
}
/**
 * Quick Comp-length Adjustment Layer spawner
 */
function createQuickAdj() {
    return runWithUndo('Adjustment Layer', function (comp) {
        var adj = comp.layers.addSolid([1, 1, 1], 'Adjustment Layer', comp.width, comp.height, comp.pixelAspect, comp.duration);
        adj.adjustmentLayer = true;
        adj.moveToBeginning();
        return {
            message: 'Created Adjustment Layer across composition.'
        };
    });
}
/**
 * Precompose all selected layers into a single composition
 */
function precomposeAll() {
    return runWithUndo('Precompose All Selected', function (comp) {
        var selected = comp.selectedLayers;
        if (!selected || selected.length === 0) {
            throw new Error('Please select at least one layer to precompose.');
        }
        var indices = [];
        for (var i = 0; i < selected.length; i++) {
            indices.push(selected[i].index);
        }
        indices.sort(function (a, b) {
            return a - b;
        });
        var compName = selected.length === 1 ? selected[0].name + ' [Precomp]' : 'Precomp [All]';
        comp.layers.precompose(indices, compName, true);
        return {
            count: indices.length,
            name: compName,
            message: 'Precomposed ' + indices.length + ' layer(s) into "' + compName + '".'
        };
    });
}
/**
 * Enable motion blur on selected layers and on the active composition
 */
function enableMotionBlur() {
    return runWithUndo('Enable Motion Blur', function (comp) {
        comp.motionBlur = true;
        var selected = comp.selectedLayers;
        var enabledCount = 0;
        if (selected && selected.length > 0) {
            for (var i = 0; i < selected.length; i++) {
                try {
                    selected[i].motionBlur = true;
                    enabledCount++;
                }
                catch (e) {
                    // ignore layers that don't support motionBlur
                }
            }
        }
        return {
            count: enabledCount,
            message: enabledCount > 0
                ? 'Enabled comp motion blur and on ' + enabledCount + ' layer(s).'
                : 'Enabled composition motion blur.'
        };
    });
}
/**
 * Apply temporal easing preset to all selected keyframes using setTemporalEaseAtKey
 */
function applyEasePreset(preset, customInfluence) {
    return runWithUndo('Apply Ease (' + preset + ')', function (comp) {
        var selectedProps = comp.selectedProperties;
        if (!selectedProps || selectedProps.length === 0) {
            throw new Error('Please select at least one keyframe to apply easing.');
        }
        var clampInf = function (val) {
            if (val < 0.1)
                return 0.1;
            if (val > 100)
                return 100;
            return val;
        };
        var inInf = 33.33;
        var outInf = 33.33;
        switch (preset) {
            case 'snappy':
                inInf = clampInf(customInfluence !== undefined ? customInfluence : 75);
                outInf = clampInf(customInfluence !== undefined ? customInfluence : 75);
                break;
            case 'smooth':
                inInf = clampInf(customInfluence !== undefined ? customInfluence : 33.33);
                outInf = clampInf(customInfluence !== undefined ? customInfluence : 33.33);
                break;
            case 'expo_in':
                inInf = clampInf(customInfluence !== undefined ? customInfluence : 85);
                outInf = 15;
                break;
            case 'expo_out':
                inInf = 15;
                outInf = clampInf(customInfluence !== undefined ? customInfluence : 85);
                break;
            case 'overshoot':
                inInf = clampInf(customInfluence !== undefined ? customInfluence : 85);
                outInf = 40;
                break;
            case 'linear':
                break;
        }
        var keysModified = 0;
        for (var p = 0; p < selectedProps.length; p++) {
            var prop = selectedProps[p];
            if (!prop || !prop.selectedKeys || prop.selectedKeys.length === 0)
                continue;
            var keys = prop.selectedKeys;
            for (var k = 0; k < keys.length; k++) {
                var keyIdx = keys[k];
                if (preset === 'linear') {
                    if (typeof prop.setInterpolationTypeAtKey === 'function') {
                        prop.setInterpolationTypeAtKey(keyIdx, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
                        keysModified++;
                    }
                }
                else if (typeof prop.setTemporalEaseAtKey === 'function') {
                    var dimCount = 1;
                    if (prop.keyInTemporalEase) {
                        try {
                            dimCount = prop.keyInTemporalEase(keyIdx).length;
                        }
                        catch (eDim) {
                            dimCount = 1;
                        }
                    }
                    var inArr = [];
                    var outArr = [];
                    for (var d = 0; d < dimCount; d++) {
                        inArr.push(new KeyframeEase(0, inInf));
                        outArr.push(new KeyframeEase(0, outInf));
                    }
                    prop.setTemporalEaseAtKey(keyIdx, inArr, outArr);
                    keysModified++;
                }
            }
        }
        if (keysModified === 0) {
            throw new Error('Please select at least one keyframe to apply easing.');
        }
        return {
            preset: preset,
            keysModified: keysModified,
            message: 'Applied "' + preset + '" easing to ' + keysModified + ' keyframe(s).'
        };
    });
}
/**
 * Sequence selected layers back-to-back with optional offset or overlap in frames
 */
function sequenceLayers(payload) {
    return runWithUndo('Sequence Layers', function (comp) {
        var selected = comp.selectedLayers;
        if (!selected || selected.length < 2) {
            throw new Error('Please select at least 2 layers to sequence.');
        }
        var stepSeconds = 0;
        if (payload && payload.overlapFrames && payload.overlapFrames > 0) {
            stepSeconds = -(payload.overlapFrames / comp.frameRate);
        }
        else if (payload && payload.offsetFrames) {
            stepSeconds = payload.offsetFrames / comp.frameRate;
        }
        var layersList = [];
        for (var i = 0; i < selected.length; i++) {
            layersList.push(selected[i]);
        }
        for (var j = 1; j < layersList.length; j++) {
            var prev = layersList[j - 1];
            var curr = layersList[j];
            var targetIn = prev.outPoint + stepSeconds;
            var delta = targetIn - curr.inPoint;
            curr.startTime += delta;
        }
        return {
            count: layersList.length,
            message: 'Sequenced ' + layersList.length + ' layer(s).'
        };
    });
}
/**
 * Split selected layers at the current composition playhead time
 */
function splitAtPlayhead() {
    return runWithUndo('Split at Playhead', function (comp) {
        var selected = comp.selectedLayers;
        if (!selected || selected.length === 0) {
            throw new Error('Please select at least one layer to split.');
        }
        var layersList = [];
        for (var i = 0; i < selected.length; i++) {
            layersList.push(selected[i]);
        }
        var t = comp.time;
        var splitCount = 0;
        for (var j = 0; j < layersList.length; j++) {
            var lyr = layersList[j];
            if (t > lyr.inPoint && t < lyr.outPoint) {
                var dup = lyr.duplicate();
                dup.moveBefore(lyr);
                lyr.outPoint = t;
                dup.inPoint = t;
                splitCount++;
            }
        }
        if (splitCount === 0) {
            throw new Error('Playhead is not inside the in/out range of any selected layer.');
        }
        return {
            count: splitCount,
            message: 'Split ' + splitCount + ' layer(s) at playhead.'
        };
    });
}

/* --- Source: src/main/lib/transform.ts --- */
// Transform and Alignment automation library for RayneTools 1.1
/**
 * Helper to set or keyframe-update a property value at compTime
 */
function setPropValueAtTime(prop, compTime, val) {
    if (prop.numKeys > 0) {
        prop.setValueAtTime(compTime, val);
    }
    else {
        prop.setValue(val);
    }
}
/**
 * Helper to shift a 1D separated position axis by delta across all keyframes or static value
 */
function shift1DProperty(prop, delta) {
    if (!prop || delta === 0)
        return;
    if (prop.numKeys > 0) {
        for (var k = 1; k <= prop.numKeys; k++) {
            prop.setValueAtKey(k, Number(prop.keyValue(k)) + delta);
        }
    }
    else {
        prop.setValue(Number(prop.value) + delta);
    }
}
/**
 * Helper to shift Position (handling both combined and dimensionsSeparated, keyframed or static)
 */
function shiftPositionProperty(transformGroup, posProp, deltaX, deltaY) {
    if (posProp.dimensionsSeparated) {
        var xProp = transformGroup.property('ADBE Position_0');
        var yProp = transformGroup.property('ADBE Position_1');
        shift1DProperty(xProp, deltaX);
        shift1DProperty(yProp, deltaY);
        return;
    }
    if (posProp.numKeys > 0) {
        for (var k = 1; k <= posProp.numKeys; k++) {
            var kv = posProp.keyValue(k);
            if (kv.length > 2) {
                posProp.setValueAtKey(k, [kv[0] + deltaX, kv[1] + deltaY, kv[2]]);
            }
            else {
                posProp.setValueAtKey(k, [kv[0] + deltaX, kv[1] + deltaY]);
            }
        }
    }
    else {
        var currentPos = posProp.value;
        if (currentPos.length > 2) {
            posProp.setValue([currentPos[0] + deltaX, currentPos[1] + deltaY, currentPos[2]]);
        }
        else {
            posProp.setValue([currentPos[0] + deltaX, currentPos[1] + deltaY]);
        }
    }
}
/**
 * 1. snapAnchorPoint(positionKey)
 * Snaps anchor point to one of 9 spatial bounding box positions:
 * TL, TC, TR, ML, C, MR, BL, BC, BR
 * Compensates layer position accurately so layer does NOT move visually on screen.
 */
function snapAnchorPoint(positionKey) {
    return runWithUndo('Snap Anchor Point (' + positionKey + ')', function (comp) {
        var selected = comp.selectedLayers;
        if (!selected || selected.length === 0) {
            throw new Error('Please select at least one layer to snap anchor point.');
        }
        var processedCount = 0;
        for (var i = 0; i < selected.length; i++) {
            var layer = selected[i];
            // Cameras and lights don't use standard 2D sourceRect bounding boxes
            if (layer instanceof CameraLayer || layer.lightType !== undefined) {
                continue;
            }
            var transformGroup = layer.property('ADBE Transform Group');
            if (!transformGroup)
                continue;
            var anchorProp = transformGroup.property('ADBE Anchor Point');
            var posProp = transformGroup.property('ADBE Position');
            if (!anchorProp || !posProp)
                continue;
            var rect = layer.sourceRectAtTime(comp.time, false);
            if (!rect || (rect.width === 0 && rect.height === 0)) {
                // Fallback to layer width/height
                rect = {
                    left: 0,
                    top: 0,
                    width: layer.width || comp.width,
                    height: layer.height || comp.height
                };
            }
            var l = rect.left;
            var t = rect.top;
            var w = rect.width;
            var h = rect.height;
            var targetX = l + w / 2;
            var targetY = t + h / 2;
            switch (positionKey) {
                case 'TL':
                    targetX = l;
                    targetY = t;
                    break;
                case 'TC':
                    targetX = l + w / 2;
                    targetY = t;
                    break;
                case 'TR':
                    targetX = l + w;
                    targetY = t;
                    break;
                case 'ML':
                    targetX = l;
                    targetY = t + h / 2;
                    break;
                case 'C':
                    targetX = l + w / 2;
                    targetY = t + h / 2;
                    break;
                case 'MR':
                    targetX = l + w;
                    targetY = t + h / 2;
                    break;
                case 'BL':
                    targetX = l;
                    targetY = t + h;
                    break;
                case 'BC':
                    targetX = l + w / 2;
                    targetY = t + h;
                    break;
                case 'BR':
                    targetX = l + w;
                    targetY = t + h;
                    break;
            }
            var oldAnchor = anchorProp.value;
            var targetAnchor = [targetX, targetY];
            if (oldAnchor && oldAnchor.length > 2) {
                targetAnchor.push(oldAnchor[2]);
            }
            // Record visual comp position of the target anchor point before modification
            var targetAnchorInCompBefore = layer.toComp(targetAnchor, comp.time);
            // Apply new Anchor Point (supports keyframed anchor as well)
            setPropValueAtTime(anchorProp, comp.time, targetAnchor);
            // Record visual comp position of the new anchor point after modification
            var targetAnchorInCompAfter = layer.toComp(targetAnchor, comp.time);
            // Calculate spatial compensation delta
            var deltaCompX = targetAnchorInCompBefore[0] - targetAnchorInCompAfter[0];
            var deltaCompY = targetAnchorInCompBefore[1] - targetAnchorInCompAfter[1];
            shiftPositionProperty(transformGroup, posProp, deltaCompX, deltaCompY);
            processedCount++;
        }
        return {
            count: processedCount,
            positionKey: positionKey,
            message: 'Snapped anchor point to [' + positionKey + '] for ' + processedCount + ' layer(s).'
        };
    });
}
/**
 * 2. fitToComp(mode)
 * Fits selected layers to composition dimensions (width, height, fill/cover, stretch)
 */
function fitToComp(mode) {
    return runWithUndo('Fit to Comp (' + mode + ')', function (comp) {
        var selected = comp.selectedLayers;
        if (!selected || selected.length === 0) {
            throw new Error('Please select at least one layer to fit to comp.');
        }
        var processed = 0;
        var compW = comp.width;
        var compH = comp.height;
        var compPAR = comp.pixelAspect || 1;
        for (var i = 0; i < selected.length; i++) {
            var layer = selected[i];
            var transform = layer.property('ADBE Transform Group');
            if (!transform)
                continue;
            var scaleProp = transform.property('ADBE Scale');
            var posProp = transform.property('ADBE Position');
            var anchorProp = transform.property('ADBE Anchor Point');
            if (!scaleProp)
                continue;
            var rect = layer.sourceRectAtTime(comp.time, false);
            var hasRect = rect && rect.width > 0 && rect.height > 0;
            var layerW = hasRect ? rect.width : (layer.width || compW);
            var layerH = hasRect ? rect.height : (layer.height || compH);
            var layerPAR = (layer.source && layer.source.pixelAspect) ? layer.source.pixelAspect : 1;
            var ratioX = ((compW * compPAR) / (layerW * layerPAR)) * 100;
            var ratioY = (compH / layerH) * 100;
            var newScale = [100, 100, 100];
            switch (mode) {
                case 'width':
                    newScale = [ratioX, ratioX, 100];
                    break;
                case 'height':
                    newScale = [ratioY, ratioY, 100];
                    break;
                case 'fill':
                    var fillRatio = Math.max(ratioX, ratioY);
                    newScale = [fillRatio, fillRatio, 100];
                    break;
                case 'stretch':
                    newScale = [ratioX, ratioY, 100];
                    break;
            }
            setPropValueAtTime(scaleProp, comp.time, newScale);
            // Re-center layer bounding box in comp, accounting for non-centered anchor point and PAR
            if (posProp) {
                var boxCenterX = hasRect ? (rect.left + rect.width / 2) : (layerW / 2);
                var boxCenterY = hasRect ? (rect.top + rect.height / 2) : (layerH / 2);
                var anchorVal = anchorProp ? anchorProp.value : [boxCenterX, boxCenterY];
                var anchorOffsetX = (boxCenterX - anchorVal[0]) * (newScale[0] / 100) * (layerPAR / compPAR);
                var anchorOffsetY = (boxCenterY - anchorVal[1]) * (newScale[1] / 100);
                var targetPosX = compW / 2 - anchorOffsetX;
                var targetPosY = compH / 2 - anchorOffsetY;
                if (posProp.dimensionsSeparated) {
                    var xProp = transform.property('ADBE Position_0');
                    var yProp = transform.property('ADBE Position_1');
                    if (xProp)
                        setPropValueAtTime(xProp, comp.time, targetPosX);
                    if (yProp)
                        setPropValueAtTime(yProp, comp.time, targetPosY);
                }
                else if (posProp.value && posProp.value.length > 2) {
                    setPropValueAtTime(posProp, comp.time, [targetPosX, targetPosY, posProp.value[2]]);
                }
                else {
                    setPropValueAtTime(posProp, comp.time, [targetPosX, targetPosY]);
                }
            }
            processed++;
        }
        return {
            count: processed,
            mode: mode,
            message: 'Fitted ' + processed + ' layer(s) to comp (' + mode + ').'
        };
    });
}
/**
 * 3. changeAspectRatio(preset)
 * Quickly changes the composition dimensions to standard presets (16:9, 9:16, 1:1, 4:5, 21:9)
 */
function changeAspectRatio(preset, customW, customH) {
    return runWithUndo('Change Comp Aspect Ratio (' + preset + ')', function (comp) {
        var targetW = 1920;
        var targetH = 1080;
        switch (preset) {
            case '16:9':
                targetW = 1920;
                targetH = 1080;
                break;
            case '9:16':
                targetW = 1080;
                targetH = 1920;
                break;
            case '1:1':
                targetW = 1080;
                targetH = 1080;
                break;
            case '4:5':
                targetW = 1080;
                targetH = 1350;
                break;
            case '21:9':
                targetW = 2560;
                targetH = 1080;
                break;
        }
        if (customW && customH) {
            targetW = customW;
            targetH = customH;
        }
        comp.width = targetW;
        comp.height = targetH;
        return {
            preset: preset,
            width: targetW,
            height: targetH,
            message: 'Comp resized to ' + preset + ' (' + targetW + 'x' + targetH + ').'
        };
    });
}

/* --- Source: src/main/lib/audio.ts --- */
// Audio Beat Detection & Keyframe Analysis library for RayneTools 1.1
/**
 * 1. generateBeatMarkers(payload)
 * - Converts audio to keyframes using AE command
 * - Analyzes "Both Channels" amplitude slider
 * - Detects local peaks above threshold percentage
 * - Inserts beat markers at exact peak timestamps
 */
function generateBeatMarkers(payload) {
    return runWithUndo('Generate Beat Markers', function (comp) {
        var thresholdPercent = payload && payload.thresholdPercent ? payload.thresholdPercent : 50;
        var prefix = (payload && payload.markerPrefix) || 'Beat';
        var createCompMarkers = payload && payload.createCompMarkers !== undefined ? payload.createCompMarkers : true;
        var createLayerMarkers = payload && payload.createLayerMarkers !== undefined ? payload.createLayerMarkers : false;
        var cleanTempLayer = payload && payload.cleanTempLayer !== undefined ? payload.cleanTempLayer : false;
        // Save original layer selection to restore later
        var originalSelection = [];
        var selectedLayers = comp.selectedLayers;
        if (selectedLayers && selectedLayers.length > 0) {
            for (var origIdx = 0; origIdx < selectedLayers.length; origIdx++) {
                originalSelection.push(selectedLayers[origIdx]);
            }
        }
        // Check if an audio layer is selected or if any layer has audio
        var selectedAudioLayer = null;
        if (selectedLayers && selectedLayers.length > 0) {
            for (var s = 0; s < selectedLayers.length; s++) {
                if (selectedLayers[s].hasAudio && selectedLayers[s].audioActive) {
                    selectedAudioLayer = selectedLayers[s];
                    break;
                }
            }
        }
        // If no layer selected with audio, check comp layers for any audio layer
        if (!selectedAudioLayer) {
            for (var l = 1; l <= comp.numLayers; l++) {
                var testLayer = comp.layer(l);
                if (testLayer.hasAudio && testLayer.audioActive) {
                    selectedAudioLayer = testLayer;
                    break;
                }
            }
        }
        if (!selectedAudioLayer) {
            throw new Error('No active audio layer found in composition. Please import or select an audio clip.');
        }
        var audioAmpLayer = null;
        try {
            // Select only the target audio layer so AE converts that specific layer
            for (var d = 1; d <= comp.numLayers; d++) {
                comp.layer(d).selected = false;
            }
            selectedAudioLayer.selected = true;
            // Snapshot existing layers before running command so we can identify the newly created layer
            var existingLayers = [];
            for (var ex = 1; ex <= comp.numLayers; ex++) {
                existingLayers.push(comp.layer(ex));
            }
            // Convert Audio to Keyframes via AE Menu Command
            var cmdId = app.findMenuCommandId('Convert Audio to Keyframes');
            if (cmdId === 0) {
                // Fallback command ID in English AE versions
                cmdId = 2771;
            }
            app.executeCommand(cmdId);
            // Locate the newly generated Audio Amplitude layer (not in existingLayers)
            for (var a = 1; a <= comp.numLayers; a++) {
                var lyr = comp.layer(a);
                if (lyr.name === 'Audio Amplitude' || lyr.name.indexOf('Audio Amplitude') !== -1) {
                    var isExisting = false;
                    for (var chk = 0; chk < existingLayers.length; chk++) {
                        if (existingLayers[chk] === lyr) {
                            isExisting = true;
                            break;
                        }
                    }
                    if (!isExisting) {
                        audioAmpLayer = lyr;
                        break;
                    }
                }
            }
            if (!audioAmpLayer) {
                throw new Error('Could not generate or locate the new "Audio Amplitude" layer.');
            }
            // Find the "Both Channels" slider property
            var effectsGroup = audioAmpLayer.property('ADBE Effect Parade');
            if (!effectsGroup) {
                throw new Error('No effects found on Audio Amplitude layer.');
            }
            var bothChannelsGroup = null;
            for (var e = 1; e <= effectsGroup.numProperties; e++) {
                var eff = effectsGroup.property(e);
                if (eff.name === 'Both Channels' || eff.matchName === 'ADBE Slider Control') {
                    bothChannelsGroup = eff;
                    break;
                }
            }
            if (!bothChannelsGroup) {
                bothChannelsGroup = effectsGroup.property(1);
            }
            if (!bothChannelsGroup) {
                throw new Error('Could not find Both Channels amplitude property.');
            }
            var sliderProp = bothChannelsGroup.property('ADBE Slider Control-0001') || bothChannelsGroup.property('Slider') || bothChannelsGroup.property(1);
            if (!sliderProp || sliderProp.numKeys === 0) {
                throw new Error('Audio amplitude generated 0 keyframes.');
            }
            var numKeys = sliderProp.numKeys;
            var values = [];
            var times = [];
            var maxVal = 0;
            for (var k = 1; k <= numKeys; k++) {
                var val = Number(sliderProp.keyValue(k));
                var time = Number(sliderProp.keyTime(k));
                values.push(val);
                times.push(time);
                if (val > maxVal) {
                    maxVal = val;
                }
            }
            if (maxVal === 0) {
                throw new Error('Audio track appears silent (max amplitude is 0).');
            }
            var cutoff = maxVal * (thresholdPercent / 100);
            var peakTimes = [];
            // Detect local maxima
            for (var i = 1; i < values.length - 1; i++) {
                var prev = values[i - 1];
                var curr = values[i];
                var next = values[i + 1];
                if (curr >= cutoff && curr > prev && curr >= next) {
                    // Enforce minimum beat spacing (e.g. at least 3 frames apart to prevent jitter)
                    var currentTime = times[i];
                    if (peakTimes.length === 0 || (currentTime - peakTimes[peakTimes.length - 1]) >= (3 / comp.frameRate)) {
                        peakTimes.push(currentTime);
                    }
                }
            }
            // Place Markers on Composition and/or Audio Layer
            var compMarkerProp = createCompMarkers ? comp.markerProperty : null;
            var layerMarkerProp = createLayerMarkers ? selectedAudioLayer.property('ADBE Marker') : null;
            for (var m = 0; m < peakTimes.length; m++) {
                var beatTime = peakTimes[m];
                var label = prefix + ' #' + (m + 1);
                if (compMarkerProp) {
                    try {
                        compMarkerProp.setValueAtTime(beatTime, new MarkerValue(label));
                    }
                    catch (err) {
                        // fallback
                    }
                }
                if (layerMarkerProp) {
                    try {
                        layerMarkerProp.setValueAtTime(beatTime, new MarkerValue(label));
                    }
                    catch (err2) {
                        // fallback
                    }
                }
            }
            if (cleanTempLayer && audioAmpLayer) {
                try {
                    audioAmpLayer.remove();
                    audioAmpLayer = null;
                }
                catch (e) {
                    // ignore
                }
            }
            return {
                beatsFound: peakTimes.length,
                maxAmplitude: Math.round(maxVal * 100) / 100,
                thresholdUsed: Math.round(cutoff * 100) / 100,
                message: 'Generated ' + peakTimes.length + ' beat markers (Sensitivity: ' + thresholdPercent + '%).'
            };
        }
        finally {
            // Restore original layer selection
            try {
                for (var r = 1; r <= comp.numLayers; r++) {
                    comp.layer(r).selected = false;
                }
                for (var o = 0; o < originalSelection.length; o++) {
                    try {
                        originalSelection[o].selected = true;
                    }
                    catch (eSel) {
                        // ignore if layer was removed
                    }
                }
            }
            catch (eRestore) {
                // ignore
            }
        }
    });
}
/**
 * 2. audioToKeyframesOnly()
 * Just converts audio to keyframes without marker generation
 */
function audioToKeyframesOnly() {
    return runWithUndo('Convert Audio to Keyframes', function (comp) {
        var cmdId = app.findMenuCommandId('Convert Audio to Keyframes');
        if (cmdId === 0)
            cmdId = 2771;
        app.executeCommand(cmdId);
        return {
            message: 'Audio converted to keyframes (Audio Amplitude layer created).'
        };
    });
}

/* --- Source: src/main/lib/fx.ts --- */
// 1-Click FX Stack Automation library for RayneTools 1.1
/**
 * Helper to add an effect by matchName or friendly name
 */
function addEffectToLayer(layer, matchName, fallbackName) {
    var effectsGroup = layer.property('ADBE Effect Parade');
    if (!effectsGroup)
        return null;
    try {
        return effectsGroup.addProperty(matchName);
    }
    catch (e) {
        if (fallbackName) {
            try {
                return effectsGroup.addProperty(fallbackName);
            }
            catch (e2) {
                // fallback
            }
        }
    }
    return null;
}
/**
 * 1. applyQuickFX(fxType)
 * 1-click effect macros for high-speed sports & music video workflows
 */
function applyQuickFX(fxType) {
    return runWithUndo('Apply FX (' + fxType + ')', function (comp) {
        var selected = comp.selectedLayers;
        if (!selected || selected.length === 0) {
            // If no layer selected, create an adjustment layer first!
            var adj = comp.layers.addSolid([1, 1, 1], 'FX [' + fxType.toUpperCase() + ']', comp.width, comp.height, comp.pixelAspect, comp.duration);
            adj.adjustmentLayer = true;
            adj.moveToBeginning();
            selected = [adj];
        }
        var processedCount = 0;
        for (var i = 0; i < selected.length; i++) {
            var layer = selected[i];
            switch (fxType) {
                case 'motion_tile':
                    var motionTile = addEffectToLayer(layer, 'ADBE Motion2', 'Motion Tile');
                    if (!motionTile) {
                        throw new Error('Failed to add Motion Tile to "' + layer.name + '".');
                    }
                    try {
                        // Output Width (prop 2) -> 300
                        var outW = motionTile.property('ADBE Motion2-0002') || motionTile.property('Output Width') || motionTile.property(2);
                        if (outW)
                            outW.setValue(300);
                        // Output Height (prop 3) -> 300
                        var outH = motionTile.property('ADBE Motion2-0003') || motionTile.property('Output Height') || motionTile.property(3);
                        if (outH)
                            outH.setValue(300);
                        // Mirror Edges (prop 4) -> true / 1
                        var mirror = motionTile.property('ADBE Motion2-0004') || motionTile.property('Mirror Edges') || motionTile.property(4);
                        if (mirror)
                            mirror.setValue(true);
                    }
                    catch (e) {
                        // ignore
                    }
                    break;
                case 'deep_glow':
                    var glow = addEffectToLayer(layer, 'ADBE Glo2', 'Glow');
                    if (!glow) {
                        throw new Error('Failed to add Glow to "' + layer.name + '".');
                    }
                    try {
                        var thresh = glow.property('ADBE Glo2-0001') || glow.property('Glow Threshold') || glow.property(1);
                        if (thresh)
                            thresh.setValue(55);
                        var radius = glow.property('ADBE Glo2-0002') || glow.property('Glow Radius') || glow.property(2);
                        if (radius)
                            radius.setValue(45);
                        var intensity = glow.property('ADBE Glo2-0003') || glow.property('Glow Intensity') || glow.property(3);
                        if (intensity)
                            intensity.setValue(1.5);
                    }
                    catch (e) {
                        // ignore
                    }
                    break;
                case 'curves':
                    var curves = addEffectToLayer(layer, 'ADBE CurvesCustom', 'Curves');
                    if (!curves) {
                        throw new Error('Failed to add Curves to "' + layer.name + '".');
                    }
                    break;
                case 'cc_lens':
                    var ccLens = addEffectToLayer(layer, 'CC Lens', 'CC Lens');
                    if (!ccLens) {
                        throw new Error('Failed to add CC Lens to "' + layer.name + '".');
                    }
                    try {
                        var sizeProp = ccLens.property('CC Lens-0001') || ccLens.property('Size') || ccLens.property(1);
                        if (sizeProp)
                            sizeProp.setValue(500);
                    }
                    catch (e) {
                        // ignore
                    }
                    break;
                case 'rsmb':
                    var forceBlur = addEffectToLayer(layer, 'CC Force Motion Blur', 'CC Force Motion Blur');
                    if (!forceBlur) {
                        throw new Error('Failed to add CC Force Motion Blur to "' + layer.name + '".');
                    }
                    break;
                case 'directional_blur':
                    var dBlur = addEffectToLayer(layer, 'ADBE Directional Blur', 'Directional Blur');
                    if (!dBlur) {
                        throw new Error('Failed to add Directional Blur to "' + layer.name + '".');
                    }
                    try {
                        var lenProp = dBlur.property('ADBE Directional Blur-0002') || dBlur.property('Blur Length') || dBlur.property(2);
                        if (lenProp)
                            lenProp.setValue(18);
                    }
                    catch (e) {
                        // ignore
                    }
                    break;
                case 'chromatic_aberration':
                    // Shift Channels for RGB separation
                    var shift = addEffectToLayer(layer, 'ADBE Shift Channels', 'Shift Channels');
                    var optics = addEffectToLayer(layer, 'ADBE Optics Compensation', 'Optics Compensation');
                    if (!shift || !optics) {
                        throw new Error('Failed to add Chromatic Aberration effects to "' + layer.name + '".');
                    }
                    try {
                        var fov = optics.property('ADBE Optics Compensation-0001') || optics.property('Field of View') || optics.property(1);
                        if (fov)
                            fov.setValue(45);
                        var reverse = optics.property('ADBE Optics Compensation-0002') || optics.property('Reverse Lens Distortion') || optics.property(2);
                        if (reverse)
                            reverse.setValue(true);
                    }
                    catch (e) {
                        // ignore
                    }
                    break;
                case 'screen_shake':
                    // Slider-controlled wiggle expression rig on Position
                    var freqSlider = addEffectToLayer(layer, 'ADBE Slider Control', 'Slider Control');
                    var ampSlider = addEffectToLayer(layer, 'ADBE Slider Control', 'Slider Control');
                    if (!freqSlider || !ampSlider) {
                        throw new Error('Failed to add Slider Controls for Screen Shake on "' + layer.name + '".');
                    }
                    freqSlider.name = 'Shake Frequency';
                    ampSlider.name = 'Shake Amplitude';
                    var freqVal = freqSlider.property('ADBE Slider Control-0001') || freqSlider.property('Slider') || freqSlider.property(1);
                    var ampVal = ampSlider.property('ADBE Slider Control-0001') || ampSlider.property('Slider') || ampSlider.property(1);
                    if (freqVal)
                        freqVal.setValue(16);
                    if (ampVal)
                        ampVal.setValue(25);
                    var transform = layer.property('ADBE Transform Group');
                    var pos = transform ? transform.property('ADBE Position') : null;
                    if (!pos) {
                        throw new Error('Layer "' + layer.name + '" has no Position property for Screen Shake.');
                    }
                    pos.expression =
                        'var freq = effect("Shake Frequency")("Slider");\n' +
                            'var amp = effect("Shake Amplitude")("Slider");\n' +
                            'wiggle(freq, amp);';
                    break;
            }
            processedCount++;
        }
        return {
            count: processedCount,
            fxType: fxType,
            message: 'Applied [' + fxType + '] macro to ' + processedCount + ' layer(s).'
        };
    });
}
/**
 * 2. copyEffects()
 * Copies all effects (or selected effects) from the selected layer to clipboard
 */
function copyEffects() {
    var comp = getActiveComp();
    if (!comp) {
        return { success: false, error: 'No active composition found. Please open a composition.' };
    }
    var selectedLayers = comp.selectedLayers;
    if (!selectedLayers || selectedLayers.length === 0) {
        return { success: false, error: 'Please select a layer with effects to copy.' };
    }
    var sourceLayer = selectedLayers[0];
    var fxGroup = sourceLayer.property('ADBE Effect Parade');
    if (!fxGroup || fxGroup.numProperties === 0) {
        return { success: false, error: 'Selected layer "' + sourceLayer.name + '" has no effects to copy.' };
    }
    try {
        // Check if user already specifically selected any individual effect
        var hasSelectedEffects = false;
        for (var i = 1; i <= fxGroup.numProperties; i++) {
            var eff = fxGroup.property(i);
            if (eff && eff.selected) {
                hasSelectedEffects = true;
                break;
            }
        }
        // Deselect any other selected layers so AE focuses strictly on sourceLayer
        for (var l = 0; l < selectedLayers.length; l++) {
            if (selectedLayers[l] !== sourceLayer) {
                selectedLayers[l].selected = false;
            }
        }
        var effectCount = 0;
        if (!hasSelectedEffects) {
            // Select all effects on this layer
            for (var j = 1; j <= fxGroup.numProperties; j++) {
                var prop = fxGroup.property(j);
                if (prop) {
                    prop.selected = true;
                    effectCount++;
                }
            }
        }
        else {
            // Count selected effects
            for (var k = 1; k <= fxGroup.numProperties; k++) {
                var p = fxGroup.property(k);
                if (p && p.selected) {
                    effectCount++;
                }
            }
        }
        // Execute Copy Command (Menu name or fallback command ID 19)
        var cmdCopy = app.findMenuCommandId('Copy');
        if (!cmdCopy || cmdCopy === 0) {
            cmdCopy = 19;
        }
        app.executeCommand(cmdCopy);
        return {
            success: true,
            message: 'Copied ' + effectCount + ' effect(s) from "' + sourceLayer.name + '" to clipboard.'
        };
    }
    catch (err) {
        return {
            success: false,
            error: 'Failed to copy effects: ' + (err && err.message ? err.message : String(err))
        };
    }
}
/**
 * 3. pasteEffects()
 * Pastes clipboard effects onto all selected target layers
 */
function pasteEffects() {
    var comp = getActiveComp();
    if (!comp) {
        return { success: false, error: 'No active composition found. Please open a composition.' };
    }
    var selectedLayers = comp.selectedLayers;
    if (!selectedLayers || selectedLayers.length === 0) {
        return { success: false, error: 'Please select one or more target layer(s) to paste effects onto.' };
    }
    app.beginUndoGroup('RayneTools: Paste FX');
    try {
        // Deselect any subproperties or individual effects on target layers so AE pastes at the layer level
        for (var i = 0; i < selectedLayers.length; i++) {
            var lyr = selectedLayers[i];
            var fxGroup = lyr.property('ADBE Effect Parade');
            if (fxGroup) {
                for (var j = 1; j <= fxGroup.numProperties; j++) {
                    var eff = fxGroup.property(j);
                    if (eff && eff.selected) {
                        eff.selected = false;
                    }
                }
            }
        }
        // Ensure all target layers remain selected
        for (var k = 0; k < selectedLayers.length; k++) {
            selectedLayers[k].selected = true;
        }
        var cmdPaste = app.findMenuCommandId('Paste');
        if (!cmdPaste || cmdPaste === 0) {
            cmdPaste = 20;
        }
        app.executeCommand(cmdPaste);
        app.endUndoGroup();
        return {
            success: true,
            message: 'Pasted effects onto ' + selectedLayers.length + ' layer(s).'
        };
    }
    catch (err) {
        app.endUndoGroup();
        return {
            success: false,
            error: 'Failed to paste effects: ' + (err && err.message ? err.message : String(err))
        };
    }
}
/**
 * 4. removeAllEffects()
 * Clears all effects from all selected layers
 */
function removeAllEffects() {
    var comp = getActiveComp();
    if (!comp) {
        return { success: false, error: 'No active composition found. Please open a composition.' };
    }
    var selectedLayers = comp.selectedLayers;
    if (!selectedLayers || selectedLayers.length === 0) {
        return { success: false, error: 'Please select one or more layer(s) to remove effects from.' };
    }
    app.beginUndoGroup('RayneTools: Remove All FX');
    try {
        var totalRemoved = 0;
        var affectedLayers = 0;
        for (var i = 0; i < selectedLayers.length; i++) {
            var lyr = selectedLayers[i];
            var fxGroup = lyr.property('ADBE Effect Parade');
            if (fxGroup && fxGroup.numProperties > 0) {
                var count = fxGroup.numProperties;
                while (fxGroup.numProperties > 0) {
                    fxGroup.property(1).remove();
                }
                totalRemoved += count;
                affectedLayers++;
            }
        }
        app.endUndoGroup();
        if (totalRemoved === 0) {
            return {
                success: true,
                message: 'No effects found on selected layer(s).'
            };
        }
        return {
            success: true,
            message: 'Removed ' + totalRemoved + ' effect(s) from ' + affectedLayers + ' layer(s).'
        };
    }
    catch (err) {
        app.endUndoGroup();
        return {
            success: false,
            error: 'Failed to remove effects: ' + (err && err.message ? err.message : String(err))
        };
    }
}
/**
 * 5. applyFFXPreset(path)
 * Applies an .ffx animation preset file to all selected layers
 */
function applyFFXPreset(path) {
    return runWithUndo('Apply FFX Preset', function (comp) {
        if (!path) {
            throw new Error('Missing preset file path.');
        }
        var presetFile = new File(path);
        if (!presetFile.exists) {
            throw new Error('Preset file not found: ' + path);
        }
        var selected = comp.selectedLayers;
        if (!selected || selected.length === 0) {
            throw new Error('Please select at least one layer to apply the FFX preset.');
        }
        for (var i = 0; i < selected.length; i++) {
            var lyr = selected[i];
            if (typeof lyr.applyPreset === 'function') {
                lyr.applyPreset(presetFile);
            }
            else {
                throw new Error('Layer "' + lyr.name + '" does not support applyPreset.');
            }
        }
        return {
            count: selected.length,
            presetName: presetFile.name,
            message: 'Applied preset "' + presetFile.name + '" to ' + selected.length + ' layer(s).'
        };
    });
}

/* --- Source: src/main/lib/project.ts --- */
// Project Maintenance & Memory Purge library for RayneTools 1.1
/**
 * 1. cleanProjectHierarchy()
 * Complete 1-click project optimizer:
 * - Removes unused footage
 * - Consolidates duplicate assets
 * - Purges all memory & disk cache
 */
function cleanProjectHierarchy() {
    if (!app.project) {
        return { success: false, error: 'No project open.' };
    }
    app.beginUndoGroup('RayneTools: Clean Project Hierarchy');
    try {
        var removedCount = 0;
        var consolidatedCount = 0;
        try {
            removedCount = app.project.removeUnusedFootage();
        }
        catch (e1) {
            // ignore
        }
        try {
            consolidatedCount = app.project.consolidateFootage();
        }
        catch (e2) {
            // ignore
        }
        // Purge memory caches
        try {
            app.purge(PurgeTarget.ALL_CACHES);
        }
        catch (e3) {
            try {
                app.purge(PurgeTarget.IMAGE_CACHES);
                app.purge(PurgeTarget.SNAPSHOT_CACHES);
            }
            catch (e4) {
                // ignore
            }
        }
        app.endUndoGroup();
        return {
            success: true,
            removedCount: removedCount,
            consolidatedCount: consolidatedCount,
            message: 'Project Cleaned: Removed ' + removedCount + ' unused item(s), consolidated ' + consolidatedCount + ' duplicates, and purged cache.'
        };
    }
    catch (err) {
        app.endUndoGroup();
        return {
            success: false,
            error: err && err.message ? err.message : String(err)
        };
    }
}
/**
 * 2. Purge all cache & RAM
 */
function purgeMemoryCaches() {
    try {
        app.purge(PurgeTarget.ALL_CACHES);
        return {
            success: true,
            message: 'Successfully purged All Memory & Disk Cache.'
        };
    }
    catch (e) {
        try {
            var cmdId = app.findMenuCommandId('All Memory & Disk Cache...');
            if (cmdId !== 0) {
                app.executeCommand(cmdId);
                return { success: true, message: 'Purged All Memory & Disk Cache via AE command.' };
            }
        }
        catch (e2) {
            // fallback
        }
        return {
            success: true,
            message: 'Purge command executed.'
        };
    }
}
/**
 * 3. Consolidate Duplicate Footage
 */
function consolidateDuplicates() {
    if (!app.project)
        return { success: false, error: 'No project open.' };
    app.beginUndoGroup('RayneTools: Consolidate Duplicates');
    try {
        var count = app.project.consolidateFootage();
        app.endUndoGroup();
        return {
            success: true,
            count: count,
            message: 'Consolidated ' + count + ' duplicate footage item(s).'
        };
    }
    catch (err) {
        app.endUndoGroup();
        return {
            success: false,
            error: err && err.message ? err.message : String(err)
        };
    }
}
/**
 * 4. Organize Project Items into structured Folders
 */
function organizeProjectFolders() {
    if (!app.project)
        return { success: false, error: 'No project open.' };
    app.beginUndoGroup('RayneTools: Organize Bins');
    try {
        var root = app.project.rootFolder;
        // Find or create category folders
        function getOrCreateFolder(name) {
            for (var i = 1; i <= root.numItems; i++) {
                var item = root.item(i);
                if (item instanceof FolderItem && item.name === name) {
                    return item;
                }
            }
            return app.project.items.addFolder(name);
        }
        var compFolder = getOrCreateFolder('_01 COMPS');
        var footageFolder = getOrCreateFolder('_02 FOOTAGE');
        var audioFolder = getOrCreateFolder('_03 AUDIO');
        var assetsFolder = getOrCreateFolder('_04 ASSETS');
        var solidsFolder = getOrCreateFolder('_05 SOLIDS');
        var movedCount = 0;
        var totalItems = app.project.numItems;
        for (var j = 1; j <= totalItems; j++) {
            var itm = app.project.item(j);
            if (!itm || itm.parentFolder !== root)
                continue;
            if (itm instanceof FolderItem)
                continue;
            if (isCompItem(itm)) {
                itm.parentFolder = compFolder;
                movedCount++;
            }
            else if (itm.typeName === 'Footage') {
                var nameLower = itm.name.toLowerCase();
                var isSolid = typeof SolidSource !== 'undefined' && itm.mainSource instanceof SolidSource;
                if (isSolid) {
                    itm.parentFolder = solidsFolder;
                }
                else if (nameLower.indexOf('.wav') !== -1 || nameLower.indexOf('.mp3') !== -1 || nameLower.indexOf('.aac') !== -1 || (itm.hasAudio && !itm.hasVideo)) {
                    itm.parentFolder = audioFolder;
                }
                else if (nameLower.indexOf('.mp4') !== -1 || nameLower.indexOf('.mov') !== -1 || nameLower.indexOf('.mxf') !== -1 || nameLower.indexOf('.avi') !== -1) {
                    itm.parentFolder = footageFolder;
                }
                else {
                    itm.parentFolder = assetsFolder;
                }
                movedCount++;
            }
        }
        app.endUndoGroup();
        return {
            success: true,
            movedCount: movedCount,
            message: 'Organized ' + movedCount + ' project item(s) into clean folders.'
        };
    }
    catch (err) {
        app.endUndoGroup();
        return {
            success: false,
            error: err && err.message ? err.message : String(err)
        };
    }
}
/**
 * 5. Delete Unused Footage items
 */
function deleteUnusedFootage() {
    if (!app.project)
        return { success: false, error: 'No project open.' };
    app.beginUndoGroup('RayneTools: Delete Unused Footage');
    try {
        var removedCount = app.project.removeUnusedFootage();
        app.endUndoGroup();
        return {
            success: true,
            removedCount: removedCount,
            message: 'Removed ' + removedCount + ' unused footage item(s).'
        };
    }
    catch (err) {
        app.endUndoGroup();
        return {
            success: false,
            error: err && err.message ? err.message : String(err)
        };
    }
}
/**
 * 6. Delete Unused Compositions (keeps active composition)
 */
function deleteUnusedComps() {
    if (!app.project)
        return { success: false, error: 'No project open.' };
    app.beginUndoGroup('RayneTools: Delete Unused Comps');
    try {
        var removedCount = 0;
        var activeItem = app.project.activeItem;
        var deletedInPass = 0;
        do {
            deletedInPass = 0;
            for (var i = app.project.numItems; i >= 1; i--) {
                var itm = app.project.item(i);
                if (isCompItem(itm) && itm !== activeItem) {
                    var usedIn = itm.usedIn;
                    if (usedIn && usedIn.length === 0) {
                        itm.remove();
                        removedCount++;
                        deletedInPass++;
                    }
                }
            }
        } while (deletedInPass > 0);
        app.endUndoGroup();
        return {
            success: true,
            removedCount: removedCount,
            message: 'Removed ' + removedCount + ' unused composition(s).'
        };
    }
    catch (err) {
        app.endUndoGroup();
        return {
            success: false,
            error: err && err.message ? err.message : String(err)
        };
    }
}

/* --- Source: src/main/lib/flow.ts --- */
// Flow Easing Engine - After Effects host implementation
// Reads selected keyframes and applies cubic Bezier / baked easing curves.
// Written in ES3-compatible TypeScript so the CEP build can transpile it.
/* ------------------------------------------------------------------ */
/* Small ES3 helpers                                                   */
/* ------------------------------------------------------------------ */
function flowNum(v, fallback) {
    var n = Number(v);
    return isFinite(n) ? n : fallback;
}
function flowClamp(v, min, max) {
    if (v < min)
        return min;
    if (v > max)
        return max;
    return v;
}
function flowIsArray(v) {
    return v !== null && typeof v === 'object' && typeof v.length === 'number' && typeof v !== 'string';
}
function flowDims(v) {
    if (flowIsArray(v))
        return v.length > 0 ? v.length : 1;
    return 1;
}
function flowInArray(arr, value) {
    for (var i = 0; i < arr.length; i++) {
        if (arr[i] === value)
            return true;
    }
    return false;
}
function flowInterpName(t) {
    try {
        if (t === KeyframeInterpolationType.LINEAR)
            return 'linear';
        if (t === KeyframeInterpolationType.BEZIER)
            return 'bezier';
        if (t === KeyframeInterpolationType.HOLD)
            return 'hold';
    }
    catch (e) { }
    return 'unknown';
}
function flowTrim(s) {
    return String(s == null ? '' : s).replace(/^\s+|\s+$/g, '');
}
/* ------------------------------------------------------------------ */
/* Selection inspection                                                */
/* ------------------------------------------------------------------ */
function flowSelectedKeys(pro) {
    var out = [];
    if (!pro || !pro.selectedKeys)
        return out;
    var numKeys = flowNum(pro.numKeys, 0);
    for (var i = 0; i < pro.selectedKeys.length; i++) {
        var k = flowNum(pro.selectedKeys[i], -1);
        if (k >= 1 && k <= numKeys && !flowInArray(out, k))
            out.push(k);
    }
    out.sort(function (a, b) { return a - b; });
    return out;
}
function flowPropertyName(pro) {
    if (!pro)
        return 'Unknown property';
    var name = '';
    try {
        name = pro.name ? String(pro.name) : '';
    }
    catch (e) { }
    if (!name) {
        try {
            name = pro.matchName ? String(pro.matchName) : 'Property';
        }
        catch (e2) { }
    }
    return name || 'Property';
}
function flowPropertyMatch(pro) {
    try {
        return pro && pro.matchName ? String(pro.matchName) : '';
    }
    catch (e) {
        return '';
    }
}
/**
 * After Effects spatial properties (Position, Anchor Point, Point Control, ...)
 * store one temporal ease per side (speed along the motion path in units/sec),
 * not one ease per value dimension.
 */
function flowIsSpatial(pro) {
    try {
        return !!(pro && pro.isSpatial === true);
    }
    catch (e) {
        return false;
    }
}
/**
 * Travel distance used for spatial temporal ease. After Effects color controls
 * keep 0..1 key values but express temporal speed in 0..255 units.
 */
function flowSpatialDistance(pro, vA, vB, dims) {
    if (!flowIsArray(vA) || !flowIsArray(vB)) {
        return Math.abs(flowNum(vB, 0) - flowNum(vA, 0));
    }
    var sum = 0;
    for (var d = 0; d < dims; d++) {
        var delta = flowNum(vB[d], 0) - flowNum(vA[d], 0);
        sum += delta * delta;
    }
    var dist = Math.sqrt(sum);
    var match = flowPropertyMatch(pro);
    if (match.indexOf('ADBE Color Control') !== -1)
        dist *= 255;
    return dist;
}
function flowPropertyExpression(pro) {
    try {
        return !!(pro && pro.expressionEnabled && pro.expression && String(pro.expression).length > 0);
    }
    catch (e) {
        return false;
    }
}
function flowCanApplyNative(pro) {
    if (!pro)
        return false;
    return typeof pro.setTemporalEaseAtKey === 'function' &&
        typeof pro.setInterpolationTypeAtKey === 'function' &&
        typeof pro.keyInTemporalEase === 'function' &&
        typeof pro.keyOutTemporalEase === 'function';
}
function flowCanBake(pro) {
    return !!(pro && typeof pro.setValueAtTime === 'function' && typeof pro.keyTime === 'function');
}
function flowInterpolationSummary(pro, keys) {
    if (!keys || keys.length === 0)
        return 'none';
    var parts = [];
    for (var i = 0; i < keys.length && i < 3; i++) {
        var k = keys[i];
        var inT = 'unknown';
        var outT = 'unknown';
        try {
            if (pro.keyInInterpolationType)
                inT = flowInterpName(pro.keyInInterpolationType(k));
        }
        catch (e) { }
        try {
            if (pro.keyOutInterpolationType)
                outT = flowInterpName(pro.keyOutInterpolationType(k));
        }
        catch (e2) { }
        parts.push(inT + '/' + outT);
    }
    return parts.join(', ');
}
/**
 * Gather everything that can actually be operated on. A pair only exists when
 * two selected keys are directly adjacent, so unrelated keyframes are never
 * disturbed.
 */
function flowCollectTargets(comp) {
    var targets = [];
    var warnings = [];
    var unsupported = false;
    var props = comp && comp.selectedProperties ? comp.selectedProperties : [];
    for (var p = 0; p < props.length; p++) {
        var pro = props[p];
        if (!pro)
            continue;
        var selected = flowSelectedKeys(pro);
        if (selected.length === 0)
            continue;
        var numKeys = flowNum(pro.numKeys, 0);
        if (numKeys < 2) {
            warnings.push(flowPropertyName(pro) + ': needs at least two keyframes.');
            continue;
        }
        if (!flowCanApplyNative(pro) && !flowCanBake(pro)) {
            unsupported = true;
            warnings.push(flowPropertyName(pro) + ': this property does not expose keyframe easing methods.');
            continue;
        }
        var pairs = [];
        for (var k = 0; k < selected.length - 1; k++) {
            var a = selected[k];
            var b = selected[k + 1];
            if (b === a + 1)
                pairs.push({ a: a, b: b });
        }
        if (pairs.length === 0) {
            warnings.push(flowPropertyName(pro) + ': select at least two adjacent keyframes.');
            continue;
        }
        if (flowPropertyExpression(pro)) {
            warnings.push(flowPropertyName(pro) + ': an expression is enabled and will override keyframe easing.');
        }
        targets.push({ pro: pro, keys: selected, pairs: pairs });
    }
    return { targets: targets, warnings: warnings, unsupported: unsupported };
}
/* ------------------------------------------------------------------ */
/* Selection info action                                               */
/* ------------------------------------------------------------------ */
function getFlowSelection() {
    var comp = getActiveComp();
    if (!comp) {
        return {
            success: true,
            data: {
                hasComp: false,
                compName: 'No active comp',
                frameRate: 0,
                selectedKeyCount: 0,
                selectedPropertyCount: 0,
                intervalCount: 0,
                properties: [],
                intervals: [],
                hasUnsupported: false,
                warnings: ['Open or select a composition to inspect keyframes.']
            }
        };
    }
    var collected = flowCollectTargets(comp);
    var properties = [];
    var intervals = [];
    var keyCount = 0;
    var intervalCount = 0;
    var props = comp.selectedProperties ? comp.selectedProperties : [];
    for (var p = 0; p < props.length; p++) {
        var pro = props[p];
        if (!pro)
            continue;
        var selected = flowSelectedKeys(pro);
        if (selected.length === 0)
            continue;
        keyCount += selected.length;
        var adjacent = 0;
        for (var i = 0; i < selected.length - 1; i++) {
            if (selected[i + 1] === selected[i] + 1)
                adjacent++;
        }
        intervalCount += adjacent;
        var firstValue = null;
        try {
            firstValue = pro.keyValue(selected[0]);
        }
        catch (e) { }
        properties.push({
            name: flowPropertyName(pro),
            matchName: flowPropertyMatch(pro),
            dims: flowDims(firstValue),
            numKeys: flowNum(pro.numKeys, 0),
            selectedKeys: selected.length,
            intervals: adjacent,
            interpolation: flowInterpolationSummary(pro, selected),
            expression: flowPropertyExpression(pro)
        });
    }
    for (var t = 0; t < collected.targets.length; t++) {
        var target = collected.targets[t];
        for (var q = 0; q < target.pairs.length; q++) {
            var pair = target.pairs[q];
            var tA = 0;
            var tB = 0;
            try {
                tA = flowNum(target.pro.keyTime(pair.a), 0);
                tB = flowNum(target.pro.keyTime(pair.b), 0);
            }
            catch (e2) { }
            intervals.push({
                propertyIndex: t,
                propertyName: flowPropertyName(target.pro),
                keyA: pair.a,
                keyB: pair.b,
                timeA: tA,
                timeB: tB,
                duration: tB - tA
            });
        }
    }
    var info = {
        hasComp: true,
        compName: comp.name ? String(comp.name) : 'Composition',
        frameRate: flowNum(comp.frameRate, 0),
        selectedKeyCount: keyCount,
        selectedPropertyCount: properties.length,
        intervalCount: intervalCount,
        properties: properties,
        intervals: intervals,
        hasUnsupported: collected.unsupported,
        warnings: collected.warnings
    };
    return { success: true, data: info };
}
/* ------------------------------------------------------------------ */
/* Read selected keyframe easing                                       */
/* ------------------------------------------------------------------ */
function flowEaseAt(ease, dim) {
    if (!ease)
        return null;
    if (flowIsArray(ease)) {
        if (ease.length === 0)
            return null;
        var idx = dim < ease.length ? dim : 0;
        return ease[idx];
    }
    return ease;
}
function flowEaseNumber(ease, dim, field, fallback) {
    var item = flowEaseAt(ease, dim);
    if (!item)
        return fallback;
    try {
        var v = item[field];
        return flowNum(v, fallback);
    }
    catch (e) {
        return fallback;
    }
}
function flowReadInterval(pro, keyA, keyB, index) {
    var propertyName = flowPropertyName(pro);
    var matchName = flowPropertyMatch(pro);
    var timeA = 0;
    var timeB = 0;
    var valueA = null;
    var valueB = null;
    try {
        timeA = flowNum(pro.keyTime(keyA), 0);
        timeB = flowNum(pro.keyTime(keyB), 0);
        valueA = pro.keyValue(keyA);
        valueB = pro.keyValue(keyB);
    }
    catch (e) {
        return { ok: false, error: propertyName + ': could not read keys ' + keyA + '-' + keyB + '.' };
    }
    var duration = timeB - timeA;
    if (duration <= 0.000001) {
        return { ok: false, error: propertyName + ': keys ' + keyA + '-' + keyB + ' share the same time, so no interval can be read.' };
    }
    var dims = Math.min(flowDims(valueA), flowDims(valueB));
    if (dims < 1)
        dims = 1;
    // Pick the dimension with the largest change for the visual reconstruction.
    var dim = 0;
    var bestDelta = -1;
    for (var d = 0; d < dims; d++) {
        var a = flowIsArray(valueA) ? flowNum(valueA[d], 0) : flowNum(valueA, 0);
        var b = flowIsArray(valueB) ? flowNum(valueB[d], 0) : flowNum(valueB, 0);
        var delta = Math.abs(b - a);
        if (delta > bestDelta) {
            bestDelta = delta;
            dim = d;
        }
    }
    var va = flowIsArray(valueA) ? flowNum(valueA[dim], 0) : flowNum(valueA, 0);
    var vb = flowIsArray(valueB) ? flowNum(valueB[dim], 0) : flowNum(valueB, 0);
    var dv = vb - va;
    var inType = null;
    var outType = null;
    try {
        if (pro.keyInInterpolationType)
            inType = pro.keyInInterpolationType(keyB);
    }
    catch (e2) { }
    try {
        if (pro.keyOutInterpolationType)
            outType = pro.keyOutInterpolationType(keyA);
    }
    catch (e3) { }
    var notes = [];
    var approximate = false;
    var curveType = 'bezier';
    var curve = { x1: 0.333, y1: 0.333, x2: 0.667, y2: 0.667 };
    var inTypeName = flowInterpName(inType);
    var outTypeName = flowInterpName(outType);
    if (inTypeName === 'hold' || outTypeName === 'hold') {
        curveType = 'hold';
        curve = { x1: 0.333, y1: 0.333, x2: 0.667, y2: 0.667 };
        approximate = true;
        notes.push('HOLD interpolation on this interval. Loaded as a Step approximation; edit and bake it to reproduce the hold with sampled keys.');
    }
    else if (inTypeName === 'linear' && outTypeName === 'linear') {
        curveType = 'linear';
        curve = { x1: 0.333, y1: 0.333, x2: 0.667, y2: 0.667 };
        notes.push('LINEAR interpolation on both sides of this interval.');
    }
    else {
        var outEase = null;
        var inEase = null;
        try {
            outEase = pro.keyOutTemporalEase(keyA);
        }
        catch (e4) { }
        try {
            inEase = pro.keyInTemporalEase(keyB);
        }
        catch (e5) { }
        var outInf = flowEaseNumber(outEase, dim, 'influence', 33.333);
        var inInf = flowEaseNumber(inEase, dim, 'influence', 33.333);
        var outSpeed = flowEaseNumber(outEase, dim, 'speed', 0);
        var inSpeed = flowEaseNumber(inEase, dim, 'speed', 0);
        var x1 = flowClamp(outInf / 100, 0.001, 0.999);
        var x2 = flowClamp(1 - inInf / 100, 0.001, 0.999);
        var y1 = x1;
        var y2 = x2;
        // Spatial properties move along one path: speed is scalar along the path,
        // so recovery uses the total travel distance rather than a single dimension.
        var spatial = flowIsSpatial(pro);
        var travel = spatial ? flowSpatialDistance(pro, valueA, valueB, dims) : dv;
        if (Math.abs(travel) > 0.000001) {
            var slopeStart = outSpeed * duration / travel;
            var slopeEnd = inSpeed * duration / travel;
            y1 = slopeStart * x1;
            y2 = 1 - slopeEnd * (1 - x2);
        }
        else {
            notes.push('The value does not change across this interval, so its handle slopes cannot be recovered.');
            approximate = true;
        }
        var y1Clamped = flowClamp(y1, -2, 3);
        var y2Clamped = flowClamp(y2, -2, 3);
        if (Math.abs(y1Clamped - y1) > 0.001 || Math.abs(y2Clamped - y2) > 0.001) {
            approximate = true;
            notes.push('Reconstructed handles exceeded the editor range and were clamped.');
        }
        curve = { x1: x1, y1: y1Clamped, x2: x2, y2: y2Clamped };
        if (dims > 1 && !spatial) {
            approximate = true;
            notes.push('Multi-dimensional value: reconstructed from dimension ' + (dim + 1) + ' of ' + dims + ' (largest change). Other dimensions may use different easing.');
        }
        if (spatial) {
            notes.push('Spatial property: reconstructed from path speed and travel distance across all dimensions.');
        }
        if (outInf < 0.1 || outInf > 99.9 || inInf < 0.1 || inInf > 99.9) {
            approximate = true;
            notes.push('Influence at the 0–100% limit was clamped to the editor range.');
        }
        if (inTypeName !== 'bezier' || outTypeName !== 'bezier') {
            curveType = 'approximate';
            approximate = true;
            notes.push('Mixed interpolation (out ' + outTypeName + ' / in ' + inTypeName + ') is approximated as a Bézier curve.');
        }
        else if (!approximate) {
            notes.push('Native Bézier temporal ease reconstructed from influence and speed.');
        }
    }
    var source = {
        propertyName: propertyName,
        matchName: matchName,
        dims: dims,
        dimension: dim,
        keyA: keyA,
        keyB: keyB,
        timeA: timeA,
        timeB: timeB,
        duration: duration,
        valueA: va,
        valueB: vb,
        inType: inTypeName,
        outType: outTypeName
    };
    var interval = {
        index: index,
        propertyName: propertyName,
        matchName: matchName,
        keyA: keyA,
        keyB: keyB,
        timeA: timeA,
        timeB: timeB,
        duration: duration,
        curve: curve,
        curveType: curveType,
        approximate: approximate,
        notes: notes,
        source: source
    };
    return { ok: true, interval: interval };
}
function flowSameReadShape(a, b) {
    if (a.curveType !== b.curveType)
        return false;
    if (a.approximate !== b.approximate)
        return false;
    if (a.source.inType !== b.source.inType || a.source.outType !== b.source.outType)
        return false;
    return Math.abs(a.curve.x1 - b.curve.x1) < 0.0005 &&
        Math.abs(a.curve.y1 - b.curve.y1) < 0.0005 &&
        Math.abs(a.curve.x2 - b.curve.x2) < 0.0005 &&
        Math.abs(a.curve.y2 - b.curve.y2) < 0.0005;
}
function readFlowKeyframes(payload) {
    var comp = getActiveComp();
    if (!comp) {
        return { success: false, error: 'No active composition found. Open or select a composition first.' };
    }
    var collected = flowCollectTargets(comp);
    if (collected.targets.length === 0) {
        return {
            success: false,
            error: 'No usable keyframe interval is selected. Select at least two adjacent keyframes on an animatable property.',
            data: { warnings: collected.warnings }
        };
    }
    // Read every adjacent selected pair so multi-interval selections can be
    // inspected one interval at a time.
    var intervals = [];
    var readErrors = [];
    for (var t = 0; t < collected.targets.length; t++) {
        var target = collected.targets[t];
        for (var q = 0; q < target.pairs.length; q++) {
            var pair = target.pairs[q];
            var read = flowReadInterval(target.pro, pair.a, pair.b, intervals.length);
            if (read.ok && read.interval)
                intervals.push(read.interval);
            else if (read.error)
                readErrors.push(read.error);
        }
    }
    if (intervals.length === 0) {
        return {
            success: false,
            error: readErrors.length > 0 ? readErrors[0] : 'No readable keyframe interval was found.',
            data: { warnings: collected.warnings.concat(readErrors) }
        };
    }
    var totalSelected = 0;
    for (var s = 0; s < collected.targets.length; s++)
        totalSelected += collected.targets[s].keys.length;
    var requested = payload && payload.intervalIndex !== undefined ? Math.floor(flowNum(payload.intervalIndex, 0)) : 0;
    if (requested < 0)
        requested = 0;
    if (requested >= intervals.length)
        requested = intervals.length - 1;
    var approxCount = 0;
    for (var a = 0; a < intervals.length; a++) {
        if (intervals[a].approximate)
            approxCount++;
    }
    var mixed = false;
    for (var m = 1; m < intervals.length; m++) {
        if (!flowSameReadShape(intervals[0], intervals[m])) {
            mixed = true;
            break;
        }
    }
    var picked = intervals[requested];
    var notes = [];
    for (var n = 0; n < picked.notes.length; n++)
        notes.push(picked.notes[n]);
    if (notes.length === 0) {
        notes.push('Native Bézier temporal ease reconstructed from influence and speed.');
    }
    intervals[requested].notes = notes;
    var summary = 'Read ' + intervals.length + ' interval' + (intervals.length === 1 ? '' : 's') +
        ' across ' + collected.targets.length + ' propert' + (collected.targets.length === 1 ? 'y' : 'ies');
    if (approxCount > 0)
        summary += ' · ' + approxCount + ' approximated';
    if (mixed)
        summary += ' · mixed easing';
    var result = {
        curve: picked.curve,
        curveType: picked.curveType,
        approximate: picked.approximate,
        notes: notes,
        source: picked.source,
        selectedKeyCount: totalSelected,
        intervalIndex: requested,
        intervalCount: intervals.length,
        intervals: intervals,
        approximateCount: approxCount,
        mixed: mixed,
        summary: summary
    };
    return { success: true, data: result, message: summary };
}
/* ------------------------------------------------------------------ */
/* Curve maths (host fallback for baking)                              */
/* ------------------------------------------------------------------ */
function flowCubic(t, p1, p2) {
    var mt = 1 - t;
    return 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t;
}
function flowCubicDerivative(t, p1, p2) {
    var mt = 1 - t;
    return 3 * mt * mt * p1 + 6 * mt * t * (p2 - p1) + 3 * t * t * (1 - p2);
}
function flowCubicYAtX(x, curve) {
    var target = flowClamp(x, 0, 1);
    var x1 = flowClamp(flowNum(curve.x1, 0.333), 0, 1);
    var x2 = flowClamp(flowNum(curve.x2, 0.667), 0, 1);
    var t = target;
    for (var i = 0; i < 12; i++) {
        var estimate = flowCubic(t, x1, x2) - target;
        if (Math.abs(estimate) < 0.000000001)
            return flowCubic(t, flowNum(curve.y1, 0.333), flowNum(curve.y2, 0.667));
        var slope = flowCubicDerivative(t, x1, x2);
        if (Math.abs(slope) < 0.0000001)
            break;
        t = t - estimate / slope;
        if (t < 0)
            t = 0;
        if (t > 1)
            t = 1;
    }
    var lo = 0;
    var hi = 1;
    t = target;
    for (var j = 0; j < 48; j++) {
        var value = flowCubic(t, x1, x2);
        if (Math.abs(value - target) < 0.000000001)
            break;
        if (value < target)
            lo = t;
        else
            hi = t;
        t = (lo + hi) / 2;
    }
    return flowCubic(t, flowNum(curve.y1, 0.333), flowNum(curve.y2, 0.667));
}
function flowSampleAt(samples, fraction) {
    if (!samples || samples.length === 0)
        return fraction;
    if (samples.length === 1)
        return flowNum(samples[0], fraction);
    var p = flowClamp(fraction, 0, 1) * (samples.length - 1);
    var i0 = Math.floor(p);
    var i1 = i0 + 1;
    if (i1 >= samples.length)
        i1 = samples.length - 1;
    var mix = p - i0;
    var v0 = flowNum(samples[i0], 0);
    var v1 = flowNum(samples[i1], v0);
    return v0 + (v1 - v0) * mix;
}
function flowBuildSamples(curve, count) {
    var out = [];
    var n = Math.max(2, Math.floor(count));
    for (var i = 0; i < n; i++) {
        out.push(flowCubicYAtX(i / (n - 1), curve));
    }
    return out;
}
function flowInterpolate(vA, vB, amount) {
    if (flowIsArray(vA) && flowIsArray(vB)) {
        var dims = Math.min(vA.length, vB.length);
        var out = [];
        for (var d = 0; d < dims; d++) {
            var a = flowNum(vA[d], 0);
            var b = flowNum(vB[d], 0);
            out.push(a + (b - a) * amount);
        }
        return out;
    }
    var sa = flowNum(vA, 0);
    var sb = flowNum(vB, 0);
    return sa + (sb - sa) * amount;
}
function flowEaseArray(source, dims, defaultSpeed, defaultInf) {
    var out = [];
    for (var d = 0; d < dims; d++) {
        var speed = defaultSpeed;
        var influence = defaultInf;
        var item = flowEaseAt(source, d);
        if (item) {
            speed = flowEaseNumber(source, d, 'speed', defaultSpeed);
            influence = flowEaseNumber(source, d, 'influence', defaultInf);
        }
        out.push(new KeyframeEase(speed, flowClamp(influence, 0.1, 100)));
    }
    return out;
}
/* ------------------------------------------------------------------ */
/* Apply                                                               */
/* ------------------------------------------------------------------ */
function flowApplyNative(target, payload, warnings) {
    var pro = target.pro;
    var curve = payload.curve;
    var direction = payload.direction || 'both';
    var modified = 0;
    var pairsDone = 0;
    if (!flowCanApplyNative(pro)) {
        warnings.push(flowPropertyName(pro) + ': native temporal easing is not available.');
        return { modified: 0, pairs: 0, added: 0 };
    }
    var y1 = flowNum(curve.y1, 0.333);
    var y2 = flowNum(curve.y2, 0.667);
    if (direction !== 'in' && direction !== 'out' && direction !== 'both')
        direction = 'both';
    var x1 = flowClamp(flowNum(curve.x1, 0.333), 0.001, 0.999);
    var x2 = flowClamp(flowNum(curve.x2, 0.667), 0.001, 0.999);
    var outInfluence = flowClamp(x1 * 100, 0.1, 100);
    var inInfluence = flowClamp((1 - x2) * 100, 0.1, 100);
    for (var p = 0; p < target.pairs.length; p++) {
        var a = target.pairs[p].a;
        var b = target.pairs[p].b;
        var tA = 0;
        var tB = 0;
        var vA = null;
        var vB = null;
        try {
            tA = flowNum(pro.keyTime(a), 0);
            tB = flowNum(pro.keyTime(b), 0);
            vA = pro.keyValue(a);
            vB = pro.keyValue(b);
        }
        catch (e) {
            warnings.push(flowPropertyName(pro) + ': could not read keys ' + a + '-' + b + '.');
            continue;
        }
        var dt = tB - tA;
        if (dt <= 0.000001) {
            warnings.push(flowPropertyName(pro) + ': keys ' + a + '-' + b + ' have no time span.');
            continue;
        }
        var dims = Math.min(flowDims(vA), flowDims(vB));
        if (dims < 1)
            dims = 1;
        var spatial = flowIsSpatial(pro);
        var easeCount = spatial ? 1 : dims;
        var outEase = [];
        var inEase = [];
        if (spatial) {
            // After Effects expects a single KeyframeEase per side for spatial
            // properties, with speed measured along the motion path (units/sec).
            var travel = flowSpatialDistance(pro, vA, vB, dims);
            var spatialOut = 0;
            var spatialIn = 0;
            if (travel > 0.0000001) {
                spatialOut = (y1 / x1) * (travel / dt);
                spatialIn = ((1 - y2) / (1 - x2)) * (travel / dt);
            }
            spatialOut = flowClamp(spatialOut, -10000000, 10000000);
            spatialIn = flowClamp(spatialIn, -10000000, 10000000);
            outEase.push(new KeyframeEase(spatialOut, outInfluence));
            inEase.push(new KeyframeEase(spatialIn, inInfluence));
        }
        else {
            for (var d = 0; d < dims; d++) {
                var av = flowIsArray(vA) ? flowNum(vA[d], 0) : flowNum(vA, 0);
                var bv = flowIsArray(vB) ? flowNum(vB[d], 0) : flowNum(vB, 0);
                var dv = bv - av;
                var outSpeed = 0;
                var inSpeed = 0;
                if (Math.abs(dv) > 0.0000001) {
                    outSpeed = (y1 / x1) * (dv / dt);
                    inSpeed = ((1 - y2) / (1 - x2)) * (dv / dt);
                }
                // Extremely large speeds can be rejected by After Effects.
                outSpeed = flowClamp(outSpeed, -10000000, 10000000);
                inSpeed = flowClamp(inSpeed, -10000000, 10000000);
                outEase.push(new KeyframeEase(outSpeed, outInfluence));
                inEase.push(new KeyframeEase(inSpeed, inInfluence));
            }
        }
        try {
            var existingInA = flowEaseArray(pro.keyInTemporalEase(a), easeCount, 0, 33.333);
            var existingOutA = flowEaseArray(pro.keyOutTemporalEase(a), easeCount, 0, 33.333);
            var existingInB = flowEaseArray(pro.keyInTemporalEase(b), easeCount, 0, 33.333);
            var existingOutB = flowEaseArray(pro.keyOutTemporalEase(b), easeCount, 0, 33.333);
            if (direction === 'out' || direction === 'both') {
                var inAtype = KeyframeInterpolationType.BEZIER;
                try {
                    if (pro.keyInInterpolationType)
                        inAtype = pro.keyInInterpolationType(a);
                }
                catch (eA) { }
                // After Effects' setTemporalEaseAtKey forces both sides of a key to
                // BEZIER, so restore the untouched side's interpolation type after it.
                pro.setTemporalEaseAtKey(a, existingInA, outEase);
                pro.setInterpolationTypeAtKey(a, inAtype, KeyframeInterpolationType.BEZIER);
                modified++;
            }
            if (direction === 'in' || direction === 'both') {
                var outBtype = KeyframeInterpolationType.BEZIER;
                try {
                    if (pro.keyOutInterpolationType)
                        outBtype = pro.keyOutInterpolationType(b);
                }
                catch (eB) { }
                pro.setTemporalEaseAtKey(b, inEase, existingOutB);
                pro.setInterpolationTypeAtKey(b, KeyframeInterpolationType.BEZIER, outBtype);
                modified++;
            }
            pairsDone++;
        }
        catch (err) {
            warnings.push(flowPropertyName(pro) + ': keys ' + a + '-' + b + ' could not be eased (' + (err && err.message ? err.message : String(err)) + ').');
        }
    }
    return { modified: modified, pairs: pairsDone, added: 0 };
}
function flowApplyBake(target, payload, frameRate, warnings) {
    var pro = target.pro;
    var added = 0;
    var pairsDone = 0;
    var samples = payload.samples && payload.samples.length >= 2 ? payload.samples : null;
    var direction = payload.direction || 'both';
    if (direction !== 'in' && direction !== 'out' && direction !== 'both')
        direction = 'both';
    if (!flowCanBake(pro)) {
        warnings.push(flowPropertyName(pro) + ': baked keyframes are not supported on this property.');
        return { added: 0, pairs: 0, modified: 0 };
    }
    var holdType = payload.hold ? KeyframeInterpolationType.HOLD : KeyframeInterpolationType.LINEAR;
    // Work backwards so inserting keys into a later interval never shifts the
    // indices of an earlier pair.
    for (var p = target.pairs.length - 1; p >= 0; p--) {
        var a = target.pairs[p].a;
        var b = target.pairs[p].b;
        var tA = 0;
        var tB = 0;
        var vA = null;
        var vB = null;
        try {
            tA = flowNum(pro.keyTime(a), 0);
            tB = flowNum(pro.keyTime(b), 0);
            vA = pro.keyValue(a);
            vB = pro.keyValue(b);
        }
        catch (e) {
            warnings.push(flowPropertyName(pro) + ': could not read keys ' + a + '-' + b + '.');
            continue;
        }
        var dt = tB - tA;
        if (dt <= 0.000001) {
            warnings.push(flowPropertyName(pro) + ': keys ' + a + '-' + b + ' have no time span.');
            continue;
        }
        var mid = tA + dt * 0.5;
        var fps = frameRate > 0 ? frameRate : 30;
        var frameSteps = Math.round(dt * fps);
        var count = 0;
        var frameCount = Math.round(frameSteps) + 1;
        if (samples) {
            // Resample the supplied curve at frame resolution; never create far more
            // keys than the interval can actually display.
            count = Math.min(samples.length, frameCount);
        }
        else {
            count = frameCount;
        }
        if (count < 4)
            count = 4;
        if (count > 181)
            count = 181;
        var addedForPair = 0;
        try {
            var beforeCount = flowNum(pro.numKeys, 0);
            var dims = Math.min(flowDims(vA), flowDims(vB));
            if (dims < 1)
                dims = 1;
            var easeCount = flowIsSpatial(pro) ? 1 : dims;
            // Capture both endpoints before inserting keys. After Effects refits
            // ease handles on a Bezier segment when keys are inserted into it, so
            // the untouched endpoint side has to be restored for per-side bakes.
            var origStartInEase = flowEaseArray(pro.keyInTemporalEase(a), easeCount, 0, 33.333);
            var origStartOutEase = flowEaseArray(pro.keyOutTemporalEase(a), easeCount, 0, 33.333);
            var origEndInEase = flowEaseArray(pro.keyInTemporalEase(b), easeCount, 0, 33.333);
            var origEndOutEase = flowEaseArray(pro.keyOutTemporalEase(b), easeCount, 0, 33.333);
            var origStartInType = KeyframeInterpolationType.LINEAR;
            var origStartOutType = KeyframeInterpolationType.LINEAR;
            var origEndInType = KeyframeInterpolationType.LINEAR;
            var origEndOutType = KeyframeInterpolationType.LINEAR;
            try {
                origStartInType = pro.keyInInterpolationType(a);
                origStartOutType = pro.keyOutInterpolationType(a);
                origEndInType = pro.keyInInterpolationType(b);
                origEndOutType = pro.keyOutInterpolationType(b);
            }
            catch (eType) { }
            if (direction === 'both') {
                // Full-interval bake: interior samples only; the endpoints already exist.
                for (var s = 1; s < count - 1; s++) {
                    var fraction = s / (count - 1);
                    var eased = samples ? flowSampleAt(samples, fraction) : flowCubicYAtX(fraction, payload.curve);
                    var time = tA + dt * fraction;
                    pro.setValueAtTime(time, flowInterpolate(vA, vB, eased));
                }
            }
            else {
                // Side bake: sample only the outgoing (first half) or incoming (second
                // half) portion of the interval and include a key at the midpoint. The
                // opposite endpoint's easing is never modified.
                var steps = Math.floor((count - 1) / 2);
                if (steps < 2)
                    steps = 2;
                if (direction === 'out') {
                    for (var oi = 1; oi <= steps; oi++) {
                        var of = oi / steps;
                        var ox = of * 0.5;
                        var oeased = samples ? flowSampleAt(samples, ox) : flowCubicYAtX(ox, payload.curve);
                        pro.setValueAtTime(tA + dt * 0.5 * of, flowInterpolate(vA, vB, oeased));
                    }
                }
                else {
                    for (var ii = 0; ii < steps; ii++) {
                        var inf = ii / steps;
                        var inx = 0.5 + inf * 0.5;
                        var ineased = samples ? flowSampleAt(samples, inx) : flowCubicYAtX(inx, payload.curve);
                        pro.setValueAtTime(mid + dt * 0.5 * inf, flowInterpolate(vA, vB, ineased));
                    }
                }
            }
            addedForPair = flowNum(pro.numKeys, 0) - beforeCount;
            // Set baked interior keys to linear (or hold) so they are not eased twice.
            var numKeys = flowNum(pro.numKeys, 0);
            for (var k = 1; k <= numKeys; k++) {
                var kt = 0;
                try {
                    kt = flowNum(pro.keyTime(k), 0);
                }
                catch (eK) {
                    continue;
                }
                var inRange = false;
                if (direction === 'both') {
                    inRange = kt > tA + 0.000001 && kt < tB - 0.000001;
                }
                else if (direction === 'out') {
                    inRange = kt > tA + 0.000001 && kt <= mid + 0.000001;
                }
                else {
                    inRange = kt >= mid - 0.000001 && kt < tB - 0.000001;
                }
                if (inRange) {
                    try {
                        pro.setInterpolationTypeAtKey(k, holdType, holdType);
                    }
                    catch (eI) { }
                }
            }
            if (direction === 'out' || direction === 'both') {
                try {
                    var inAtype = holdType;
                    if (pro.keyInInterpolationType)
                        inAtype = pro.keyInInterpolationType(a);
                    pro.setInterpolationTypeAtKey(a, inAtype, holdType);
                }
                catch (eA) { }
            }
            if (direction === 'in' || direction === 'both') {
                try {
                    // The original end key has shifted by the number of inserted samples.
                    var endIndex = b + addedForPair;
                    var outBtype = holdType;
                    if (pro.keyOutInterpolationType)
                        outBtype = pro.keyOutInterpolationType(endIndex);
                    pro.setInterpolationTypeAtKey(endIndex, holdType, outBtype);
                }
                catch (eB) { }
            }
            // Per-side bakes leave the opposite endpoint completely untouched.
            if (direction === 'out') {
                try {
                    var untouchedEnd = b + addedForPair;
                    pro.setTemporalEaseAtKey(untouchedEnd, origEndInEase, origEndOutEase);
                    pro.setInterpolationTypeAtKey(untouchedEnd, origEndInType, origEndOutType);
                }
                catch (eEnd) { }
            }
            else if (direction === 'in') {
                try {
                    pro.setTemporalEaseAtKey(a, origStartInEase, origStartOutEase);
                    pro.setInterpolationTypeAtKey(a, origStartInType, origStartOutType);
                }
                catch (eStart) { }
            }
            added += addedForPair;
            pairsDone++;
        }
        catch (err) {
            warnings.push(flowPropertyName(pro) + ': baking keys ' + a + '-' + b + ' failed (' + (err && err.message ? err.message : String(err)) + ').');
        }
    }
    return { added: added, pairs: pairsDone, modified: 0 };
}
function applyFlowCurve(payload) {
    if (!payload || !payload.curve) {
        return { success: false, error: 'No easing curve supplied.' };
    }
    var mode = payload.mode === 'bake' ? 'bake' : 'native';
    var direction = payload.direction || 'both';
    if (direction !== 'in' && direction !== 'out' && direction !== 'both')
        direction = 'both';
    var isHold = !!payload.hold;
    var result = runWithUndo('Apply easing curve', function (comp) {
        var collected = flowCollectTargets(comp);
        if (collected.targets.length === 0) {
            throw new Error('Select at least two adjacent keyframes on one or more animatable properties.');
        }
        var warnings = [];
        for (var w = 0; w < collected.warnings.length; w++)
            warnings.push(collected.warnings[w]);
        var modified = 0;
        var added = 0;
        var pairsDone = 0;
        var propertiesDone = 0;
        var frameRate = flowNum(comp.frameRate, 30);
        for (var t = 0; t < collected.targets.length; t++) {
            var target = collected.targets[t];
            var res;
            if (mode === 'bake') {
                res = flowApplyBake(target, payload, frameRate, warnings);
            }
            else {
                res = flowApplyNative(target, payload, warnings);
            }
            if (res.pairs > 0) {
                propertiesDone++;
                pairsDone += res.pairs;
                modified += res.modified;
                added += res.added;
            }
        }
        if (pairsDone === 0) {
            var reason = warnings.length > 0 ? warnings.join(' ') : 'No compatible keyframe interval was found.';
            throw new Error(reason);
        }
        var dirNote = '';
        if (direction === 'out')
            dirNote = ' (outgoing side only; incoming sides preserved)';
        else if (direction === 'in')
            dirNote = ' (incoming side only; outgoing sides preserved)';
        var message = '';
        if (mode === 'bake') {
            var sideNote = '';
            if (direction === 'out')
                sideNote = ' first half only';
            else if (direction === 'in')
                sideNote = ' second half only';
            message = 'Baked ' + pairsDone + ' interval' + (pairsDone === 1 ? '' : 's') +
                ' across ' + propertiesDone + ' propert' + (propertiesDone === 1 ? 'y' : 'ies') +
                ' into ' + added + ' sampled key' + (added === 1 ? '' : 's') + sideNote +
                ' at ' + (Math.round(frameRate * 100) / 100) + ' fps (' + (isHold ? 'hold' : 'linear') +
                ' interpolation). Frame-resolution approximation' + dirNote + '; one AE undo group.';
        }
        else {
            message = 'Applied native temporal ease to ' + pairsDone + ' interval' + (pairsDone === 1 ? '' : 's') +
                ' across ' + propertiesDone + ' propert' + (propertiesDone === 1 ? 'y' : 'ies') +
                ' using keyframe influence and speed' + dirNote + '. No keys were added; exact cubic Bézier timing.';
        }
        return {
            properties: propertiesDone,
            pairs: pairsDone,
            keysModified: modified,
            keysAdded: added,
            mode: mode,
            direction: direction,
            warnings: warnings,
            message: message
        };
    });
    return result;
}

/* --- Source: src/main/index.ts --- */
// RayneTools 1.1 - ExtendScript Host Dispatcher
/**
 * Global ExtendScript Dispatcher function callable from CEP CSInterface.evalScript()
 */
function rayneToolsDispatch(action, payloadStr) {
    try {
        var payload = {};
        if (payloadStr && typeof payloadStr === 'string' && payloadStr.length > 0) {
            try {
                payload = jsonHelper.parse(payloadStr);
            }
            catch (e) {
                payload = {};
            }
        }
        var result = { success: false, error: 'Unknown action: ' + action };
        switch (action) {
            // Composition status
            case 'get_comp_info':
                result = { success: true, data: getCompInfoData() };
                break;
            // Layers
            case 'spawn_per_clip_adj':
                result = createPerClipAdjustmentLayers();
                break;
            case 'spawn_precomp_separate':
                result = precomposeSeparately();
                break;
            case 'spawn_null_controller':
                var parentSelected = payload && payload.parentSelected !== undefined ? payload.parentSelected : true;
                result = createNullController(parentSelected);
                break;
            case 'spawn_camera_rig':
                result = createCameraRig();
                break;
            case 'spawn_adj_layer':
                result = createQuickAdj();
                break;
            case 'spawn_solid':
                result = createQuickSolid(payload ? payload.color : undefined, payload ? payload.name : undefined);
                break;
            // Transform & Alignment
            case 'snap_anchor':
                if (!payload || !payload.positionKey) {
                    result = { success: false, error: 'Missing positionKey for snap_anchor' };
                }
                else {
                    result = snapAnchorPoint(payload.positionKey);
                }
                break;
            case 'fit_comp':
                if (!payload || !payload.mode) {
                    result = { success: false, error: 'Missing fit mode' };
                }
                else {
                    result = fitToComp(payload.mode);
                }
                break;
            case 'aspect_ratio':
                if (!payload || !payload.preset) {
                    result = { success: false, error: 'Missing aspect ratio preset' };
                }
                else {
                    result = changeAspectRatio(payload.preset, payload.width, payload.height);
                }
                break;
            // Audio
            case 'beat_markers':
                result = generateBeatMarkers(payload || { thresholdPercent: 50 });
                break;
            case 'audio_keyframes_only':
                result = audioToKeyframesOnly();
                break;
            // FX
            case 'apply_fx':
                if (!payload || !payload.fxType) {
                    result = { success: false, error: 'Missing fxType' };
                }
                else {
                    result = applyQuickFX(payload.fxType);
                }
                break;
            case 'apply_ffx_preset':
                if (!payload || !payload.path) {
                    result = { success: false, error: 'Missing FFX preset path' };
                }
                else {
                    result = applyFFXPreset(payload.path);
                }
                break;
            // Project Maintenance
            case 'clean_project':
            case 'clean_hierarchy':
                result = cleanProjectHierarchy();
                break;
            case 'delete_unused_comps':
                result = deleteUnusedComps();
                break;
            case 'delete_unused_footage':
                result = deleteUnusedFootage();
                break;
            case 'consolidate_duplicates':
                result = consolidateDuplicates();
                break;
            case 'purge_cache':
                result = purgeMemoryCaches();
                break;
            case 'organize_folders':
                result = organizeProjectFolders();
                break;
            // New: Layer tools
            case 'spawn_precomp_all':
                result = precomposeAll();
                break;
            case 'spawn_motion_blur':
                result = enableMotionBlur();
                break;
            case 'interpolate_keyframes':
                result = applyEasePreset('smooth', 33.33);
                break;
            case 'apply_ease_preset':
                if (!payload || !payload.preset) {
                    result = { success: false, error: 'Missing ease preset' };
                }
                else {
                    result = applyEasePreset(payload.preset, payload.influence);
                }
                break;
            case 'sequence_layers':
                result = sequenceLayers(payload);
                break;
            case 'split_at_playhead':
                result = splitAtPlayhead();
                break;
            // FX utilities
            case 'copy_effects':
                result = copyEffects();
                break;
            case 'paste_effects':
                result = pasteEffects();
                break;
            case 'remove_all_fx':
                result = removeAllEffects();
                break;
            // Flow easing graph editor
            case 'flow_selection_info':
                result = getFlowSelection();
                break;
            case 'flow_read_keyframes':
                result = readFlowKeyframes(payload);
                break;
            case 'flow_apply_curve':
                result = applyFlowCurve(payload);
                break;
            // System
            case 'save_project':
                try {
                    if (!app.project) {
                        result = { success: false, error: 'No project open.' };
                        break;
                    }
                    app.project.save();
                    result = { success: true, message: 'Project saved successfully.' };
                }
                catch (e7) {
                    result = { success: false, error: e7 && e7.message ? e7.message : String(e7) };
                }
                break;
            case 'quit_ae':
                try {
                    app.quit();
                    result = { success: true, message: 'After Effects closing...' };
                }
                catch (e8) {
                    result = { success: false, error: e8 && e8.message ? e8.message : String(e8) };
                }
                break;
            case 'comp_settings':
                try {
                    var cmdSettings = app.findMenuCommandId('Composition Settings...');
                    if (!cmdSettings || cmdSettings === 0) {
                        cmdSettings = 2007; // AE Comp Settings Command ID
                    }
                    app.executeCommand(cmdSettings);
                    result = { success: true, message: 'Composition settings opened.' };
                }
                catch (e9) {
                    result = { success: false, error: e9 && e9.message ? e9.message : String(e9) };
                }
                break;
            default:
                result = { success: false, error: 'Unrecognized action: ' + action };
                break;
        }
        return jsonHelper.stringify(result);
    }
    catch (globalErr) {
        return jsonHelper.stringify({
            success: false,
            error: globalErr && globalErr.message ? globalErr.message : String(globalErr)
        });
    }
}
// Bind to ExtendScript global objects so CSInterface.evalScript can invoke rayneToolsDispatch directly.
// ExtendScript throws on `typeof window` when window is undeclared, so only touch the
// ExtendScript `$` host object here; the CEP host exposes it on $.global.
(function () {
    if (typeof $ !== 'undefined' && $) {
        var hostGlobal = $.global || $;
        hostGlobal.rayneToolsDispatch = rayneToolsDispatch;
        hostGlobal.rayneToolsPing = function () {
            return jsonHelper.stringify({ success: true, message: 'RayneTools 1.1 Host Engine Online' });
        };
    }
})();


// Explicit Global Assignment for AE ExtendScript
if (typeof $ !== "undefined") {
  $.global.rayneToolsDispatch = rayneToolsDispatch;
  $.rayneToolsDispatch = rayneToolsDispatch;
  $.global.rayneToolsPing = function() { return '{"success":true,"message":"Host Engine Ready"}'; };
}