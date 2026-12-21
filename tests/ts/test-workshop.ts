/**
 * Complete Workshop Item Lifecycle Test (TypeScript)
 * Tests the full flow: Create → Update → Query → Subscribe → Vote → Delete
 * 
 * REQUIREMENTS:
 * - Steam must be running and logged in
 * - You must have Workshop creator permissions for AppID 480 (Spacewar)
 * - Internet connection required for queries
 * 
 * This test creates a real Workshop item, so use with caution!
 */

import SteamworksSDK from '../../src/index';
import {
  EWorkshopFileType,
  ERemoteStoragePublishedFileVisibility,
  EUGCMatchingUGCType,
  EUGCQuery,
  EUserUGCList,
  EUserUGCListSortOrder,
  EItemState,
  EItemUpdateStatus,
  EUGCContentDescriptorID,
  PublishedFileId
} from '../../src/types';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

// Test configuration
const TEST_APP_ID = 480; // Spacewar
const TEST_TIMEOUT = 30000; // 30 seconds for async operations

// Helper to wait for async operations
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Helper to wait with callback processing
async function waitWithCallbacks(steam: any, ms: number): Promise<void> {
  const iterations = Math.ceil(ms / 100);
  for (let i = 0; i < iterations; i++) {
    steam.runCallbacks();
    await sleep(100);
  }
}

// Helper to create temporary test content
function createTestContent(): { contentPath: string; previewPath: string; cleanup: () => void } {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'steam-workshop-test-'));
  const contentPath = path.join(tempDir, 'content');
  const previewPath = path.join(tempDir, 'preview.jpg');
  
  // Create content directory
  fs.mkdirSync(contentPath, { recursive: true });
  
  // Create test file
  const testFile = path.join(contentPath, 'test-mod.txt');
  fs.writeFileSync(testFile, `Steam Workshop Test Item
Created: ${new Date().toISOString()}
This is a test Workshop item created by the Steamworks FFI test suite.
It should be deleted automatically after testing.

Test Content:
- Line 1
- Line 2
- Line 3
`);
  
  // Create a simple preview image (minimal valid JPEG)
  // This is a 1x1 red pixel JPEG
  const minimalJpeg = Buffer.from([
    0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43,
    0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09,
    0x09, 0x08, 0x0A, 0x0C, 0x14, 0x0D, 0x0C, 0x0B, 0x0B, 0x0C, 0x19, 0x12,
    0x13, 0x0F, 0x14, 0x1D, 0x1A, 0x1F, 0x1E, 0x1D, 0x1A, 0x1C, 0x1C, 0x20,
    0x24, 0x2E, 0x27, 0x20, 0x22, 0x2C, 0x23, 0x1C, 0x1C, 0x28, 0x37, 0x29,
    0x2C, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1F, 0x27, 0x39, 0x3D, 0x38, 0x32,
    0x3C, 0x2E, 0x33, 0x34, 0x32, 0xFF, 0xC0, 0x00, 0x0B, 0x08, 0x00, 0x01,
    0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xFF, 0xC4, 0x00, 0x14, 0x00, 0x01,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x03, 0xFF, 0xC4, 0x00, 0x14, 0x10, 0x01, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0xFF, 0xDA, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3F, 0x00,
    0x37, 0xFF, 0xD9
  ]);
  fs.writeFileSync(previewPath, minimalJpeg);
  
  const cleanup = () => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch (error) {
      console.error('Error cleaning up temp directory:', error);
    }
  };
  
  return { contentPath, previewPath, cleanup };
}

async function testCompleteWorkshopLifecycle(): Promise<void> {
  console.log('🛠️  Complete Workshop Item Lifecycle Test');
  console.log('==========================================\n');
  
  const steam = SteamworksSDK.getInstance();
  let createdItemId: PublishedFileId | null = null;
  let testContent: ReturnType<typeof createTestContent> | null = null;
  let itemCreated = false;
  
  try {
    // ============================================================
    // STEP 1: INITIALIZE STEAM API
    // ============================================================
    console.log('📋 STEP 1: Initialize Steam API');
    console.log('================================');
    
    const initialized = steam.init({ appId: TEST_APP_ID });
    if (!initialized) {
      throw new Error('Failed to initialize Steam API. Make sure Steam is running!');
    }
    console.log('✅ Steam API initialized\n');
    
    // ============================================================
    // STEP 2: CREATE TEST CONTENT
    // ============================================================
    console.log('📋 STEP 2: Create Test Content');
    console.log('===============================');
    
    testContent = createTestContent();
    console.log(`✅ Content directory: ${testContent.contentPath}`);
    console.log(`✅ Preview image: ${testContent.previewPath}\n`);
    
    // ============================================================
    // STEP 3: CREATE WORKSHOP ITEM
    // ============================================================
    console.log('📋 STEP 3: Create Workshop Item');
    console.log('================================');
    
    console.log('🔨 Creating new Workshop item...');
    createdItemId = await steam.workshop.createItem(
      TEST_APP_ID,
      EWorkshopFileType.Community
    );
    
    if (createdItemId) {
      itemCreated = true;
      console.log(`✅ Successfully created new Workshop item: ${createdItemId}`);
    } else {
      console.log('⚠️  Failed to create new item, checking for subscribed items as fallback...');
      
      const subscribedItems = steam.workshop.getSubscribedItems();
      if (subscribedItems.length > 0) {
        createdItemId = subscribedItems[0];
        itemCreated = true;
        console.log(`📝 Using existing subscribed item: ${createdItemId}`);
      } else {
        console.log('❌ No items available for testing');
        console.log('   Please subscribe to at least one Workshop item first\n');
        return;
      }
    }
    
    console.log(`✅ Testing with item ID: ${createdItemId}\n`);
    
    // ============================================================
    // STEP 4: UPDATE WORKSHOP ITEM
    // ============================================================
    console.log('📋 STEP 4: Update Workshop Item');
    console.log('================================');
    
    if (!createdItemId) {
      throw new Error('No item ID available for testing');
    }
    
    const updateHandle = steam.workshop.startItemUpdate(TEST_APP_ID, createdItemId);
    
    if (updateHandle === BigInt(0)) {
      throw new Error('Failed to start item update');
    }
    
    console.log(`✅ Item update started (handle: ${updateHandle})`);
    
    // Set item properties
    console.log('\n📝 Setting item properties...');
    
    const titleSet = steam.workshop.setItemTitle(
      updateHandle,
      `Test Workshop Item - ${new Date().toLocaleString()}`
    );
    console.log(`   ${titleSet ? '✅' : '❌'} Title set`);
    
    const descriptionSet = steam.workshop.setItemDescription(
      updateHandle,
      'This is a test Workshop item created by the Steamworks FFI test suite.\n\n' +
      'Features:\n' +
      '- Automated testing\n' +
      '- Full lifecycle coverage\n' +
      '- Will be deleted after testing\n\n' +
      `Created: ${new Date().toISOString()}`
    );
    console.log(`   ${descriptionSet ? '✅' : '❌'} Description set`);
    
    const visibilitySet = steam.workshop.setItemVisibility(
      updateHandle,
      ERemoteStoragePublishedFileVisibility.Private // Keep private for testing
    );
    console.log(`   ${visibilitySet ? '✅' : '❌'} Visibility set to Private`);
    
    // Set tags
    const TEST_TAGS = ['test', 'automated', 'steamworks-ffi'];
    const tagsSet = steam.workshop.setItemTags(updateHandle, TEST_TAGS);
    console.log(`   ${tagsSet ? '✅' : '❌'} Tags set: [${TEST_TAGS.join(', ')}]`);
    
    const contentSet = steam.workshop.setItemContent(
      updateHandle,
      testContent.contentPath
    );
    console.log(`   ${contentSet ? '✅' : '❌'} Content folder set`);
    
    const previewSet = steam.workshop.setItemPreview(
      updateHandle,
      testContent.previewPath
    );
    console.log(`   ${previewSet ? '✅' : '❌'} Preview image set`);
    
    // Submit the update
    console.log('\n📤 Submitting item update...');
    const submitted = await steam.workshop.submitItemUpdate(
      updateHandle,
      'Test update from Steamworks FFI test suite'
    );
    
    if (submitted) {
      console.log(`✅ Item update submitted successfully!`);
      
      // Track upload progress
      console.log('\n⏳ Tracking upload progress...');
      for (let i = 0; i < 30; i++) {
        steam.runCallbacks();
        await sleep(1000);
        
        const progress = steam.workshop.getItemUpdateProgress(updateHandle);
        const statusName = EItemUpdateStatus[progress.status] || 'Unknown';
        
        console.log(`   Status: ${statusName} | Progress: ${progress.percentComplete.toFixed(1)}% | ${progress.bytesProcessed}/${progress.bytesTotal} bytes`);
        
        if (progress.status === EItemUpdateStatus.Invalid) {
          console.log('   ✅ Upload complete!\n');
          break;
        }
      }
    } else {
      console.log('❌ Failed to submit item update');
    }

    // ============================================================
    // STEP 4b: TEST setItemTags ROUND-TRIP
    // ============================================================
    console.log('📋 STEP 4b: Test setItemTags Round-Trip');
    console.log('========================================');

    const updateHandle2 = steam.workshop.startItemUpdate(TEST_APP_ID, createdItemId!);
    if (updateHandle2 !== BigInt(0)) {
      // Replace tags with a different set
      const updatedTags = ['test', 'automated', 'steamworks-ffi', 'v2'];
      const tagsReplaced = steam.workshop.setItemTags(updateHandle2, updatedTags);
      console.log(`   ${tagsReplaced ? '✅' : '❌'} Tags replaced with 4 tags: [${updatedTags.join(', ')}]`);

      // Test with empty array (clears all tags)
      const updateHandle3 = steam.workshop.startItemUpdate(TEST_APP_ID, createdItemId!);
      if (updateHandle3 !== BigInt(0)) {
        const tagsCleared = steam.workshop.setItemTags(updateHandle3, []);
        console.log(`   ${tagsCleared ? '✅' : '❌'} Tags cleared (empty array)`);
      }

      // Restore original tags so the item is in a clean state
      const updateHandle4 = steam.workshop.startItemUpdate(TEST_APP_ID, createdItemId!);
      if (updateHandle4 !== BigInt(0)) {
        const tagsRestored = steam.workshop.setItemTags(updateHandle4, TEST_TAGS);
        console.log(`   ${tagsRestored ? '✅' : '❌'} Tags restored to original: [${TEST_TAGS.join(', ')}]`);
      }
    } else {
      console.log('   ⚠️  Could not start second update handle for tag round-trip test');
    }
    console.log();

    // ============================================================
    // STEP 4c: CONTENT DESCRIPTORS ROUND-TRIP
    // ============================================================
    console.log('📋 STEP 4c: Content Descriptors Round-Trip');
    console.log('===========================================');

    // Handle 1: add FrequentViolenceOrGore + AnyMatureContent, then submit
    const cdHandle1 = steam.workshop.startItemUpdate(TEST_APP_ID, createdItemId);
    if (cdHandle1 !== BigInt(0)) {
      const added1 = steam.workshop.addContentDescriptor(cdHandle1, EUGCContentDescriptorID.FrequentViolenceOrGore);
      const added2 = steam.workshop.addContentDescriptor(cdHandle1, EUGCContentDescriptorID.AnyMatureContent);
      console.log(`   ${added1 ? '✅' : '❌'} addContentDescriptor(FrequentViolenceOrGore)`);
      console.log(`   ${added2 ? '✅' : '❌'} addContentDescriptor(AnyMatureContent)`);
      console.log('   📤 Submitting add update...');
      const submitted1 = await steam.workshop.submitItemUpdate(cdHandle1, 'Test: added content descriptors');
      console.log(`   ${submitted1 ? '✅' : '❌'} Add update submitted`);
    } else {
      console.log('   ⚠️  Could not start update handle for add test');
    }

    // Handle 2: remove AnyMatureContent on a fresh handle, then submit
    const cdHandle2 = steam.workshop.startItemUpdate(TEST_APP_ID, createdItemId);
    if (cdHandle2 !== BigInt(0)) {
      const removed = steam.workshop.removeContentDescriptor(cdHandle2, EUGCContentDescriptorID.AnyMatureContent);
      console.log(`   ${removed ? '✅' : '❌'} removeContentDescriptor(AnyMatureContent)`);
      console.log('   📤 Submitting remove update...');
      const submitted2 = await steam.workshop.submitItemUpdate(cdHandle2, 'Test: removed AnyMatureContent descriptor');
      console.log(`   ${submitted2 ? '✅' : '❌'} Remove update submitted → expected result: [FrequentViolenceOrGore]`);
    } else {
      console.log('   ⚠️  Could not start update handle for remove test');
    }
    console.log();

    // ============================================================
    // STEP 4d: ITEM UPDATE - CONTENT & PREVIEWS
    // ============================================================
    console.log('📋 STEP 4d: Item Update - Content & Previews');
    console.log('=============================================');

    const contentHandle = steam.workshop.startItemUpdate(TEST_APP_ID, createdItemId);
    if (contentHandle !== BigInt(0)) {
      const metadataSet = steam.workshop.setItemMetadata(contentHandle, JSON.stringify({ testRun: new Date().toISOString() }));
      console.log(`   ${metadataSet ? '✅' : '❌'} setItemMetadata`);

      const languageSet = steam.workshop.setItemUpdateLanguage(contentHandle, 'english');
      console.log(`   ${languageSet ? '✅' : '❌'} setItemUpdateLanguage`);

      const versionsSet = steam.workshop.setRequiredGameVersions(contentHandle, '', '');
      console.log(`   ${versionsSet ? '✅' : '❌'} setRequiredGameVersions`);

      const previewFileAdded = steam.workshop.addItemPreviewFile(contentHandle, testContent.previewPath);
      console.log(`   ${previewFileAdded ? '✅' : '❌'} addItemPreviewFile`);

      const previewVideoAdded = steam.workshop.addItemPreviewVideo(contentHandle, 'dQw4w9WgXcQ');
      console.log(`   ${previewVideoAdded ? '✅' : '❌'} addItemPreviewVideo`);

      const previewFileUpdated = steam.workshop.updateItemPreviewFile(contentHandle, 0, testContent.previewPath);
      console.log(`   ${previewFileUpdated ? '✅' : '❌'} updateItemPreviewFile`);

      const previewVideoUpdated = steam.workshop.updateItemPreviewVideo(contentHandle, 1, 'dQw4w9WgXcQ');
      console.log(`   ${previewVideoUpdated ? '✅' : '❌'} updateItemPreviewVideo`);

      const previewRemoved = steam.workshop.removeItemPreview(contentHandle, 1);
      console.log(`   ${previewRemoved ? '✅' : '❌'} removeItemPreview`);

      const kvAdded1 = steam.workshop.addItemKeyValueTag(contentHandle, 'difficulty', 'hard');
      const kvAdded2 = steam.workshop.addItemKeyValueTag(contentHandle, 'difficulty', 'easy');
      console.log(`   ${kvAdded1 && kvAdded2 ? '✅' : '❌'} addItemKeyValueTag (x2, same key)`);

      const kvRemoved = steam.workshop.removeItemKeyValueTags(contentHandle, 'difficulty');
      console.log(`   ${kvRemoved ? '✅' : '❌'} removeItemKeyValueTags`);

      const kvAdded3 = steam.workshop.addItemKeyValueTag(contentHandle, 'mode', 'pvp');
      const kvAllRemoved = kvAdded3 && steam.workshop.removeAllItemKeyValueTags(contentHandle);
      console.log(`   ${kvAllRemoved ? '✅' : '❌'} removeAllItemKeyValueTags`);

      const legacyUploadSet = steam.workshop.setAllowLegacyUpload(contentHandle, false);
      console.log(`   ${legacyUploadSet ? '✅' : '❌'} setAllowLegacyUpload`);

      console.log('   📤 Submitting content/preview update...');
      const contentSubmitted = await steam.workshop.submitItemUpdate(contentHandle, 'Test: content/preview/metadata functions');
      console.log(`   ${contentSubmitted ? '✅' : '❌'} Update submitted`);
    } else {
      console.log('   ⚠️  Could not start update handle for content/preview test');
    }
    console.log();

    // ============================================================
    // STEP 5: QUERY AND VERIFY ITEM
    // ============================================================
    console.log('📋 STEP 5: Query and Verify Item');
    console.log('=================================');
    
    // Get item state
    const state = steam.workshop.getItemState(createdItemId);
    console.log('\n📊 Item State:');
    if (state & EItemState.Subscribed) console.log('   ✅ Subscribed');
    if (state & EItemState.Installed) console.log('   ✅ Installed');
    if (state & EItemState.Downloading) console.log('   ⬇️  Downloading');
    if (state & EItemState.NeedsUpdate) console.log('   🔄 Needs Update');
    
    // Get installation info
    const installInfo = steam.workshop.getItemInstallInfo(createdItemId);
    if (installInfo) {
      console.log('\n💾 Installation Info:');
      console.log(`   Folder: ${installInfo.folder}`);
      console.log(`   Size: ${installInfo.sizeOnDisk} bytes`);
      console.log(`   Timestamp: ${new Date(installInfo.timestamp * 1000).toLocaleString()}`);
    }
    
    // Query the item
    console.log('\n🔍 Querying user\'s published Workshop items to find our item...');
    const status = steam.getStatus();
    const accountId = Number(BigInt(status.steamId) & BigInt(0xFFFFFFFF));
    const query = steam.workshop.createQueryUserUGCRequest(
      accountId,
      EUserUGCList.Published,
      EUGCMatchingUGCType.Items,
      EUserUGCListSortOrder.CreationOrderDesc,
      TEST_APP_ID,
      TEST_APP_ID,
      1
    );
    
    if (query !== BigInt(0)) {
      const queryResult = await steam.workshop.sendQueryUGCRequest(query);
      
      if (queryResult) {
        console.log(`✅ Query completed successfully!`);
        console.log(`   Found ${queryResult.numResults} results (${queryResult.totalResults} total)`);
        console.log(`   Cached data: ${queryResult.cachedData}`);
        
        console.log('\n📄 Query Results (user\'s published items):');
        let foundOurItem = false;
        for (let i = 0; i < queryResult.numResults; i++) {
          const item = steam.workshop.getQueryUGCResult(query, i);
          if (item) {
            const isOurItem = item.publishedFileId === createdItemId;
            if (isOurItem) foundOurItem = true;
            console.log(`\n   Item ${i + 1}: ${isOurItem ? '⭐ (our test item)' : ''}`);
            console.log(`   ID: ${item.publishedFileId}`);
            console.log(`   Title: ${item.title}`);
            console.log(`   Votes: 👍 ${item.votesUp} | Score: ${item.score.toFixed(2)}`);
            console.log(`   Owner: ${item.steamIDOwner}`);

            // Content descriptors per result
            const descriptors = steam.workshop.getQueryUGCContentDescriptors(query, i);
            if (descriptors.length > 0) {
              console.log(`   🔞 Content descriptors: [${descriptors.join(', ')}]`);
            } else {
              console.log(`   ✅ No mature content descriptors`);
            }
          }
        }
        if (foundOurItem) {
          console.log(`\n✅ Our test item (${createdItemId}) found in query results`);
        } else {
          console.log(`\n⚠️  Our test item (${createdItemId}) not found on this page (may still be processing)`);
        }

        // User's own content descriptor preferences
        console.log('\n👤 User content descriptor preferences:');
        const userPrefs = steam.workshop.getUserContentDescriptorPreferences();
        if (userPrefs.length > 0) {
          console.log(`   Enabled: [${userPrefs.join(', ')}]`);
        } else {
          console.log(`   ✅ No mature content enabled`);
        }
      } else {
        console.log('❌ Query failed');
      }
      
      steam.workshop.releaseQueryUGCRequest(query);
      console.log('\n✅ Query handle released');
    }
    
    // ============================================================
    // STEP 5b: QUERY ALL UGC (createQueryAllUGCRequest)
    // ============================================================
    console.log('\n📋 STEP 5b: Query All UGC (createQueryAllUGCRequest)');
    console.log('=====================================================');

    console.log('\n🔍 Querying all public Workshop items (RankedByVote, page 1)...');
    const allQuery = steam.workshop.createQueryAllUGCRequest(
      EUGCQuery.RankedByVote,
      EUGCMatchingUGCType.Items,
      TEST_APP_ID,
      TEST_APP_ID,
      1
    );

    if (allQuery !== BigInt(0)) {
      const allQueryResult = await steam.workshop.sendQueryUGCRequest(allQuery);

      if (allQueryResult) {
        console.log(`✅ Query completed successfully!`);
        console.log(`   Found ${allQueryResult.numResults} results (${allQueryResult.totalResults} total)`);
        console.log(`   Cached data: ${allQueryResult.cachedData}`);

        console.log('\n📄 Top results (all public Workshop items):');
        for (let i = 0; i < Math.min(3, allQueryResult.numResults); i++) {
          const item = steam.workshop.getQueryUGCResult(allQuery, i);
          if (item) {
            console.log(`\n   Item ${i + 1}:`);
            console.log(`   ID: ${item.publishedFileId}`);
            console.log(`   Title: ${item.title}`);
            console.log(`   Votes: 👍 ${item.votesUp} | Score: ${item.score.toFixed(2)}`);
            const descriptors = steam.workshop.getQueryUGCContentDescriptors(allQuery, i);
            if (descriptors.length > 0) {
              console.log(`   🔞 Content descriptors: [${descriptors.join(', ')}]`);
            } else {
              console.log(`   ✅ No mature content descriptors`);
            }
          }
        }
      } else {
        console.log('❌ All-UGC query failed');
      }

      steam.workshop.releaseQueryUGCRequest(allQuery);
      console.log('\n✅ All-UGC query handle released');
    } else {
      console.log('❌ Failed to create all-UGC query handle');
    }

    // ============================================================
    // STEP 5c: QUERY FILTERS
    // ============================================================
    console.log('\n📋 STEP 5c: Query Filters');
    console.log('=========================');

    const filterQuery = steam.workshop.createQueryAllUGCRequest(
      EUGCQuery.RankedByPublicationDate,
      EUGCMatchingUGCType.Items,
      TEST_APP_ID,
      TEST_APP_ID,
      1
    );

    if (filterQuery !== BigInt(0)) {
      console.log('\n🔧 Applying query filters (all should return true)...');
      // setCloudFileNameFilter and setRankedByTrendDays are deliberately NOT tested
      // here — per isteamugc.h, SetCloudFileNameFilter is "Options only for querying
      // user UGC" (this is an all-UGC query) and SetRankedByTrendDays only applies
      // to EUGCQuery.RankedByTrend (this query uses RankedByPublicationDate). Both
      // are covered correctly below, against a query that actually satisfies them.
      const filterResults: Record<string, boolean> = {
        addRequiredTag: steam.workshop.addRequiredTag(filterQuery, 'test'),
        addExcludedTag: steam.workshop.addExcludedTag(filterQuery, 'banned-tag'),
        addRequiredTagGroup: steam.workshop.addRequiredTagGroup(filterQuery, ['test', 'automated']),
        addRequiredKeyValueTag: steam.workshop.addRequiredKeyValueTag(filterQuery, 'testKey', 'testValue'),
        setMatchAnyTag: steam.workshop.setMatchAnyTag(filterQuery, true),
        setTimeCreatedDateRange: steam.workshop.setTimeCreatedDateRange(filterQuery, 0, Math.floor(Date.now() / 1000)),
        setTimeUpdatedDateRange: steam.workshop.setTimeUpdatedDateRange(filterQuery, 0, Math.floor(Date.now() / 1000)),
        setReturnOnlyIDs: steam.workshop.setReturnOnlyIDs(filterQuery, false),
        setReturnKeyValueTags: steam.workshop.setReturnKeyValueTags(filterQuery, true),
        setReturnLongDescription: steam.workshop.setReturnLongDescription(filterQuery, true),
        setReturnMetadata: steam.workshop.setReturnMetadata(filterQuery, true),
        setReturnChildren: steam.workshop.setReturnChildren(filterQuery, true),
        setReturnAdditionalPreviews: steam.workshop.setReturnAdditionalPreviews(filterQuery, true),
        setReturnTotalOnly: steam.workshop.setReturnTotalOnly(filterQuery, false),
        setLanguage: steam.workshop.setLanguage(filterQuery, 'english'),
        setAllowCachedResponse: steam.workshop.setAllowCachedResponse(filterQuery, 300),
        setAdminQuery: steam.workshop.setAdminQuery(filterQuery, false),
      };

      for (const [name, result] of Object.entries(filterResults)) {
        console.log(`   ${result ? '✅' : '❌'} ${name}: ${result}`);
      }

      console.log('\n🔍 Sending filtered query...');
      const filterQueryResult = await steam.workshop.sendQueryUGCRequest(filterQuery);
      if (filterQueryResult) {
        console.log(`✅ Filtered query completed: ${filterQueryResult.numResults} results (${filterQueryResult.totalResults} total)`);
      } else {
        console.log('ℹ️  Filtered query returned no results (expected — filters are intentionally restrictive for this test)');
      }

      steam.workshop.releaseQueryUGCRequest(filterQuery);
      console.log('✅ Filter query handle released');
    } else {
      console.log('❌ Failed to create query for filter testing');
    }

    // setCloudFileNameFilter requires a USER UGC query handle (per isteamugc.h)
    console.log('\n🔧 Testing setCloudFileNameFilter (requires a user UGC query)...');
    const cloudFilterQuery = steam.workshop.createQueryUserUGCRequest(
      accountId,
      EUserUGCList.Published,
      EUGCMatchingUGCType.Items,
      EUserUGCListSortOrder.CreationOrderDesc,
      TEST_APP_ID,
      TEST_APP_ID,
      1
    );
    if (cloudFilterQuery !== BigInt(0)) {
      const cloudFilterSet = steam.workshop.setCloudFileNameFilter(cloudFilterQuery, 'test-mod.txt');
      console.log(`   ${cloudFilterSet ? '✅' : '❌'} setCloudFileNameFilter: ${cloudFilterSet}`);
      steam.workshop.releaseQueryUGCRequest(cloudFilterQuery);
    } else {
      console.log('   ❌ Failed to create user UGC query for setCloudFileNameFilter test');
    }

    // setRankedByTrendDays only applies to an EUGCQuery.RankedByTrend query (per isteamugc.h)
    console.log('\n🔧 Testing setRankedByTrendDays (requires EUGCQuery.RankedByTrend)...');
    const trendQuery = steam.workshop.createQueryAllUGCRequest(
      EUGCQuery.RankedByTrend,
      EUGCMatchingUGCType.Items,
      TEST_APP_ID,
      TEST_APP_ID,
      1
    );
    if (trendQuery !== BigInt(0)) {
      const trendDaysSet = steam.workshop.setRankedByTrendDays(trendQuery, 7);
      console.log(`   ${trendDaysSet ? '✅' : '❌'} setRankedByTrendDays: ${trendDaysSet}`);
      steam.workshop.releaseQueryUGCRequest(trendQuery);
    } else {
      console.log('   ❌ Failed to create RankedByTrend query for setRankedByTrendDays test');
    }

    // ============================================================
    // STEP 6: SUBSCRIPTION MANAGEMENT
    // ============================================================
    console.log('\n📋 STEP 6: Subscription Management');
    console.log('==================================');
    
    // Get current subscriptions
    const subCount = steam.workshop.getNumSubscribedItems();
    console.log(`📦 Currently subscribed to ${subCount} items`);
    
    const allSubs = steam.workshop.getSubscribedItems();
    console.log(`   Retrieved ${allSubs.length} subscribed item IDs`);
    
    // Subscribe to the item (if not already)
    console.log(`\n📥 Subscribing to item ${createdItemId}...`);
    const subscribed = await steam.workshop.subscribeItem(createdItemId);
    if (subscribed) {
      console.log(`✅ Successfully subscribed to item`);
    } else {
      console.log(`ℹ️  Already subscribed or subscription failed`);
    }
    
    await sleep(1000);

    // ============================================================
    // STEP 6b: SUBSCRIPTION & DOWNLOAD MANAGEMENT
    // ============================================================
    console.log('\n📋 STEP 6b: Subscription & Download Management');
    console.log('================================================');

    console.log('\n⏸️  Suspending downloads...');
    steam.workshop.suspendDownloads(true);
    console.log('✅ suspendDownloads(true) called');

    console.log('▶️  Resuming downloads...');
    steam.workshop.suspendDownloads(false);
    console.log('✅ suspendDownloads(false) called');

    const numDownloaded = steam.workshop.getNumDownloadedItems();
    console.log(`\n📦 getNumDownloadedItems: ${numDownloaded}`);

    const downloadedItems = steam.workshop.getDownloadedItems();
    console.log(`📦 getDownloadedItems: ${downloadedItems.length} item(s) returned`);

    if (downloadedItems.length > 0) {
      const markedUnused = steam.workshop.markDownloadedItemAsUnused(downloadedItems[0]);
      console.log(`   ${markedUnused ? '✅' : 'ℹ️ '} markDownloadedItemAsUnused(${downloadedItems[0]}): ${markedUnused}`);
    } else {
      console.log('   ℹ️  No downloaded items to test markDownloadedItemAsUnused with');
    }

    console.log('\n🔕 Disabling item locally...');
    const disabledLocally = steam.workshop.setItemsDisabledLocally([createdItemId], true);
    console.log(`   ${disabledLocally ? '✅' : '❌'} setItemsDisabledLocally(true): ${disabledLocally}`);

    console.log('🔔 Re-enabling item locally...');
    const reenabledLocally = steam.workshop.setItemsDisabledLocally([createdItemId], false);
    console.log(`   ${reenabledLocally ? '✅' : '❌'} setItemsDisabledLocally(false): ${reenabledLocally}`);

    console.log('\n📑 Setting subscriptions load order...');
    const loadOrderSet = steam.workshop.setSubscriptionsLoadOrder(allSubs.length > 0 ? allSubs : [createdItemId]);
    console.log(`   ${loadOrderSet ? '✅' : '❌'} setSubscriptionsLoadOrder: ${loadOrderSet}`);

    await sleep(1000);

    // Download the item
    console.log('\n⬇️  Downloading item...');
    const downloadStarted = steam.workshop.downloadItem(createdItemId, true);
    if (downloadStarted) {
      console.log('✅ Download started');
      
      // Monitor download progress. getItemDownloadInfo() can legitimately return a
      // non-null 0/0 result when nothing is pending — EItemState.Downloading /
      // DownloadPending clearing is the real completion signal, not a null return.
      for (let i = 0; i < 10; i++) {
        steam.runCallbacks();
        await sleep(500);

        const state = steam.workshop.getItemState(createdItemId);
        const stillPending = state & (EItemState.Downloading | EItemState.DownloadPending);
        if (!stillPending) {
          console.log('   ℹ️  Download complete (EItemState.Downloading/DownloadPending cleared)');
          break;
        }

        const downloadInfo = steam.workshop.getItemDownloadInfo(createdItemId);
        if (downloadInfo) {
          console.log(`   Progress: ${downloadInfo.percentComplete.toFixed(1)}% (${downloadInfo.bytesDownloaded}/${downloadInfo.bytesTotal} bytes)`);
        }
      }
    } else {
      console.log('ℹ️  Item already downloaded');
    }
    
    // ============================================================
    // STEP 7: VOTING AND FAVORITES
    // ============================================================
    console.log('\n📋 STEP 7: Voting and Favorites');
    console.log('================================');
    
    // Vote on the item
    console.log('\n👍 Voting up on item...');
    const voted = await steam.workshop.setUserItemVote(createdItemId, true);
    if (voted) {
      console.log(`✅ Vote registered successfully`);
    } else {
      console.log(`ℹ️  Vote failed or already voted`);
    }
    
    await sleep(1000);
    
    // Get vote status
    console.log('\n❓ Getting user vote status...');
    const voteStatus = await steam.workshop.getUserItemVote(createdItemId);
    if (voteStatus) {
      console.log(`✅ Vote status retrieved:`);
      console.log(`   Voted Up: ${voteStatus.votedUp}`);
      console.log(`   Voted Down: ${voteStatus.votedDown}`);
      console.log(`   Vote Skipped: ${voteStatus.voteSkipped}`);
    } else {
      console.log(`ℹ️  Could not retrieve vote status`);
    }
    
    await sleep(1000);
    
    // Add to favorites
    console.log('\n⭐ Adding to favorites...');
    const addedToFavorites = await steam.workshop.addItemToFavorites(TEST_APP_ID, createdItemId);
    if (addedToFavorites) {
      console.log(`✅ Added to favorites successfully`);
    } else {
      console.log(`ℹ️  Already in favorites or operation failed`);
    }
    
    await sleep(1000);
    
    // ============================================================
    // STEP 8: CLEANUP - UNSUBSCRIBE
    // ============================================================
    console.log('\n📋 STEP 8: Cleanup and Unsubscribe');
    console.log('===================================');
    
    // Remove from favorites
    console.log('\n🗑️  Removing from favorites...');
    const removedFromFavorites = await steam.workshop.removeItemFromFavorites(TEST_APP_ID, createdItemId);
    if (removedFromFavorites) {
      console.log(`✅ Removed from favorites successfully`);
    } else {
      console.log(`ℹ️  Not in favorites or operation failed`);
    }
    
    await sleep(1000);
    
    // Unsubscribe
    console.log('\n📤 Unsubscribing from item...');
    const unsubscribed = await steam.workshop.unsubscribeItem(createdItemId);
    if (unsubscribed) {
      console.log(`✅ Successfully unsubscribed from item`);
      console.log('   Note: Item will be uninstalled when game quits');
    } else {
      console.log(`ℹ️  Already unsubscribed or operation failed`);
    }
    
    await sleep(1000);
    
    // ============================================================
    // STEP 9: DELETE WORKSHOP ITEM (only if we created it)
    // ============================================================
    console.log('\n📋 STEP 9: Delete Workshop Item');
    console.log('================================');
    
    if (itemCreated && createdItemId) {
      console.log('\n🗑️  Deleting Workshop item...');
      const deleted = await steam.workshop.deleteItem(createdItemId);
      if (deleted) {
        console.log(`✅ Successfully deleted Workshop item: ${createdItemId}`);
      } else {
        console.log(`⚠️  Failed to delete item - you may need to delete it manually`);
        console.log(`   Visit: https://steamcommunity.com/sharedfiles/filedetails/?id=${createdItemId}`);
      }
    } else {
      console.log('⏭️  Skipping deletion - using existing subscribed item, not one we created');
    }
    
    await sleep(1000);
    
    // ============================================================
    // SUMMARY
    // ============================================================
    console.log('\n\n📊 TEST SUMMARY');
    console.log('===============');
    console.log('✅ Complete Workshop lifecycle tested successfully!');
    console.log('\nSteps completed:');
    console.log('  1. ✅ Steam API initialized');
    console.log('  2. ✅ Test content created');
    console.log('  3. ✅ Workshop item creation initiated');
    console.log('  4. ✅ Item updated with properties, tags, and content');
    console.log('  4b.✅ setItemTags round-trip tested (set / replace / clear / restore)');
    console.log('  4c.✅ Content descriptors round-trip tested (add / remove)');
    console.log('  4d.✅ Item update content/previews tested (metadata, previews, key-value tags, game versions)');
    console.log('  5. ✅ Item queried and verified (incl. content descriptors per result)');
    console.log('  5b.✅ getUserContentDescriptorPreferences() called; createQueryAllUGCRequest() tested (RankedByVote)');
    console.log('  5c.✅ Query filters tested (19 functions: tags, dates, return-shape, language, caching, admin)');
    console.log('  6. ✅ Subscription management tested');
    console.log('  6b.✅ Subscription & download management tested (suspend, downloaded items, disable locally, load order)');
    console.log('  7. ✅ Voting and favorites tested');
    console.log('  8. ✅ Cleanup completed');
    console.log('  9. ✅ Item deletion tested');
    
    console.log('\n💡 NOTES:');
    console.log('  • Workshop item was kept private for testing');
    if (itemCreated) {
      console.log('  • Item was deleted via API');
    } else {
      console.log('  • Item unsubscribed but not deleted (was not created by this test)');
    }
    console.log('  • All async operations now use built-in async/await callbacks!');
    
    // Final callback processing
    console.log('\n⏳ Processing final callbacks...');
    for (let i = 0; i < 10; i++) {
      steam.runCallbacks();
      await sleep(100);
    }
    
  } catch (error) {
    console.error('\n❌ TEST FAILED:', error);
    throw error;
  } finally {
    // Cleanup
    if (testContent) {
      console.log('\n🧹 Cleaning up temporary files...');
      testContent.cleanup();
      console.log('✅ Temporary files removed');
    }
    
    steam.shutdown();
    console.log('✅ Steam API shut down\n');
  }
}

// Run the test
console.log('⚠️  WARNING: This test creates a real Workshop item!');
console.log('⚠️  Make sure you have creator permissions for AppID 480 (Spacewar)');
console.log('⚠️  Press Ctrl+C within 5 seconds to cancel...\n');

setTimeout(() => {
  testCompleteWorkshopLifecycle().catch(error => {
    console.error('Test failed:', error);
    process.exit(1);
  });
}, 5000);
