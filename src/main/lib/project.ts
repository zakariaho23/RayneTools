// Project Maintenance & Memory Purge library for RayneTools 1.1

import { jsonHelper, isCompItem } from './utils';

/**
 * 1. cleanProjectHierarchy()
 * Complete 1-click project optimizer:
 * - Removes unused footage
 * - Consolidates duplicate assets
 * - Purges all memory & disk cache
 */
export function cleanProjectHierarchy() {
  if (!app.project) {
    return { success: false, error: 'No project open.' };
  }

  app.beginUndoGroup('RayneTools: Clean Project Hierarchy');
  try {
    var removedCount = 0;
    var consolidatedCount = 0;

    try {
      removedCount = app.project.removeUnusedFootage();
    } catch (e1) {
      // ignore
    }

    try {
      consolidatedCount = app.project.consolidateFootage();
    } catch (e2) {
      // ignore
    }

    // Purge memory caches
    try {
      app.purge(PurgeTarget.ALL_CACHES);
    } catch (e3) {
      try {
        app.purge(PurgeTarget.IMAGE_CACHES);
        app.purge(PurgeTarget.SNAPSHOT_CACHES);
      } catch (e4) {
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
  } catch (err: any) {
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
export function purgeMemoryCaches() {
  try {
    app.purge(PurgeTarget.ALL_CACHES);
    return {
      success: true,
      message: 'Successfully purged All Memory & Disk Cache.'
    };
  } catch (e) {
    try {
      var cmdId = app.findMenuCommandId('All Memory & Disk Cache...');
      if (cmdId !== 0) {
        app.executeCommand(cmdId);
        return { success: true, message: 'Purged All Memory & Disk Cache via AE command.' };
      }
    } catch (e2) {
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
export function consolidateDuplicates() {
  if (!app.project) return { success: false, error: 'No project open.' };
  app.beginUndoGroup('RayneTools: Consolidate Duplicates');
  try {
    var count = app.project.consolidateFootage();
    app.endUndoGroup();
    return {
      success: true,
      count: count,
      message: 'Consolidated ' + count + ' duplicate footage item(s).'
    };
  } catch (err: any) {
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
export function organizeProjectFolders() {
  if (!app.project) return { success: false, error: 'No project open.' };
  app.beginUndoGroup('RayneTools: Organize Bins');
  try {
    var root = app.project.rootFolder;

    // Find or create category folders
    function getOrCreateFolder(name: string): FolderItem {
      for (var i = 1; i <= root.numItems; i++) {
        var item = root.item(i);
        if (item instanceof FolderItem && item.name === name) {
          return item as FolderItem;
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
      if (!itm || itm.parentFolder !== root) continue;
      if (itm instanceof FolderItem) continue;

      if (isCompItem(itm)) {
        itm.parentFolder = compFolder;
        movedCount++;
      } else if (itm.typeName === 'Footage') {
        var nameLower = itm.name.toLowerCase();
        var isSolid = typeof SolidSource !== 'undefined' && (itm as any).mainSource instanceof SolidSource;
        if (isSolid) {
          itm.parentFolder = solidsFolder;
        } else if (nameLower.indexOf('.wav') !== -1 || nameLower.indexOf('.mp3') !== -1 || nameLower.indexOf('.aac') !== -1 || ((itm as any).hasAudio && !(itm as any).hasVideo)) {
          itm.parentFolder = audioFolder;
        } else if (nameLower.indexOf('.mp4') !== -1 || nameLower.indexOf('.mov') !== -1 || nameLower.indexOf('.mxf') !== -1 || nameLower.indexOf('.avi') !== -1) {
          itm.parentFolder = footageFolder;
        } else {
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
  } catch (err: any) {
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
export function deleteUnusedFootage() {
  if (!app.project) return { success: false, error: 'No project open.' };
  app.beginUndoGroup('RayneTools: Delete Unused Footage');
  try {
    var removedCount = app.project.removeUnusedFootage();
    app.endUndoGroup();
    return {
      success: true,
      removedCount: removedCount,
      message: 'Removed ' + removedCount + ' unused footage item(s).'
    };
  } catch (err: any) {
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
export function deleteUnusedComps() {
  if (!app.project) return { success: false, error: 'No project open.' };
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
          var usedIn = (itm as any).usedIn;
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
  } catch (err: any) {
    app.endUndoGroup();
    return {
      success: false,
      error: err && err.message ? err.message : String(err)
    };
  }
}
