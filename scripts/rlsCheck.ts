import { randomBytes, randomUUID } from 'node:crypto';
import { config as loadEnv } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/supabase';

// Read keys strictly from .env.local; never log or print keys, emails, or passwords.
loadEnv({ path: '.env.local' });

const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim();
const publishableKey = process.env.VITE_SUPABASE_ANON_KEY?.trim();
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const adminEmail = process.env.ADMIN_EMAIL?.trim();
const adminPassword = process.env.ADMIN_PASSWORD;

if (!supabaseUrl || !publishableKey) {
  console.error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env.local. Cannot run RLS checks.'
  );
  process.exit(1);
}

interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: CheckResult[] = [];

function record(name: string, passed: boolean, detail: string) {
  results.push({ name, passed, detail });
  const label = passed ? 'PASS' : 'FAIL';
  console.log(`[${label}] ${name} — ${detail}`);
}

const isBlocked = (error: unknown, data: unknown[] | null | undefined): boolean =>
  Boolean(error) || !data || data.length === 0;

function makePublishableClient() {
  return createClient<Database>(supabaseUrl!, publishableKey!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

// Minimal valid 1x1 transparent PNG for storage upload tests
const TINY_PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

async function runAnonChecks(runId: number, markerPhone: string, markerTag: string) {
  const anonClient = makePublishableClient();
  const ownerPhotoPath = `${randomUUID()}/rls-check-${runId}.png`;
  const dummyUuid = '00000000-0000-0000-0000-000000000000';

  // 1. Can read all public cars (verify real full fleet count & driver fields, no hidden rows) and active discounts
  const { data: carsData, error: carsErr } = await anonClient
    .from('cars')
    .select(
      'id, slug, name, price_daily, available, self_drive_available, driver_available, driver_price_daily, driver_price_weekly, driver_price_monthly'
    )
    .order('sort_order', { ascending: true });

  const hasDriverCols =
    Array.isArray(carsData) &&
    carsData.length > 0 &&
    typeof carsData[0].driver_available === 'boolean' &&
    typeof carsData[0].self_drive_available === 'boolean' &&
    'driver_price_daily' in carsData[0] &&
    'driver_price_weekly' in carsData[0] &&
    'driver_price_monthly' in carsData[0];

  const hiddenTempoLeaked = (carsData ?? []).some((c) => !c.available || c.slug === 'tempo-traveller');

  record(
    '[Anon] Read all public cars with driver fields (hidden excluded)',
    !carsErr && Array.isArray(carsData) && carsData.length >= 16 && hasDriverCols && !hiddenTempoLeaked,
    carsErr
      ? carsErr.message
      : `Returned ${carsData?.length ?? 0} row(s), driver fields=${hasDriverCols}, hidden leaked=${hiddenTempoLeaked}`
  );

  // Verify public Auth sign-ups are disabled (disable_signup = true)
  const signupTestClient = makePublishableClient();
  const { error: publicSignupErr } = await signupTestClient.auth.signUp({
    email: `rls.blocked.signup.${runId}@joyrides-test.local`,
    password: 'BlockedSignup#123!',
  });
  record(
    '[Auth] Block public self-signup (disable_signup enabled)',
    Boolean(publicSignupErr),
    publicSignupErr ? publicSignupErr.message : 'Unexpectedly allowed public signup'
  );

  const sampleCarId = carsData?.[0]?.id ?? 'renault-kwid';
  const sampleCarDailyPrice = carsData?.[0]?.price_daily ?? 1600;

  const { data: discountsData, error: discountsErr } = await anonClient
    .from('discounts')
    .select('id, title, code, active')
    .eq('active', true)
    .limit(50);

  const leakedCoded = (discountsData ?? []).filter((d) => d.code !== null);
  record(
    '[Anon] Read active automatic discounts (code IS NULL only)',
    !discountsErr && Array.isArray(discountsData) && leakedCoded.length === 0,
    discountsErr
      ? discountsErr.message
      : `Returned ${discountsData?.length ?? 0} auto discount(s), ${leakedCoded.length} coded leaked`
  );

  // 2. Cannot read car_floor_prices, offers, owner_applications, or contacts
  const { data: floorRead, error: floorReadErr } = await anonClient
    .from('car_floor_prices')
    .select('*')
    .limit(5);
  record(
    '[Anon] Block SELECT on car_floor_prices',
    isBlocked(floorReadErr, floorRead),
    floorReadErr ? floorReadErr.message : `Returned ${floorRead?.length ?? 0} row(s)`
  );

  const { data: offersRead, error: offersReadErr } = await anonClient
    .from('offers')
    .select('*')
    .limit(5);
  record(
    '[Anon] Block SELECT on offers',
    isBlocked(offersReadErr, offersRead),
    offersReadErr ? offersReadErr.message : `Returned ${offersRead?.length ?? 0} row(s)`
  );

  const { data: appsRead, error: appsReadErr } = await anonClient
    .from('owner_applications')
    .select('*')
    .limit(5);
  record(
    '[Anon] Block SELECT on owner_applications',
    isBlocked(appsReadErr, appsRead),
    appsReadErr ? appsReadErr.message : `Returned ${appsRead?.length ?? 0} row(s)`
  );

  const { data: contactsRead, error: contactsReadErr } = await anonClient
    .from('contacts')
    .select('*')
    .limit(5);
  record(
    '[Anon] Block SELECT on contacts',
    isBlocked(contactsReadErr, contactsRead),
    contactsReadErr ? contactsReadErr.message : `Returned ${contactsRead?.length ?? 0} row(s)`
  );

  // 3. Direct anon INSERT on offers must now be blocked (submit_offer RPC is the only public entry point)
  const { error: offerInsErr } = await anonClient.from('offers').insert({
    car_id: sampleCarId,
    name: `${markerTag} Direct Offer`,
    phone: '9876543210',
    offered_price: 1400,
    status: 'pending',
  });
  record(
    '[Anon] Block direct INSERT on offers',
    Boolean(offerInsErr),
    offerInsErr ? offerInsErr.message : 'Unexpectedly allowed direct INSERT into offers'
  );

  const { error: appInsErr } = await anonClient.from('owner_applications').insert({
    owner_name: `${markerTag} Direct Owner`,
    phone: '9876543210',
    car_model: 'Maruti Swift',
    year: 2023,
    expected_price: 2500,
    city: 'Nizampet',
    note: 'Direct insert attempt',
    photo_urls: [],
    consent: true,
    status: 'pending',
  });
  record(
    '[Anon] Block direct INSERT on owner_applications',
    Boolean(appInsErr),
    appInsErr
      ? appInsErr.message
      : 'Unexpectedly allowed direct INSERT into owner_applications'
  );

  const { error: contactInsErr } = await anonClient.from('contacts').insert({
    name: `${markerTag} Direct Contact`,
    phone: '9876543210',
    source: 'booking',
    consent: true,
    opted_out: false,
  });
  record(
    '[Anon] Block direct INSERT on contacts',
    Boolean(contactInsErr),
    contactInsErr
      ? contactInsErr.message
      : 'Unexpectedly allowed direct INSERT into contacts'
  );

  // Cannot update or delete offers, owner_applications, or contacts
  const { data: offerUpd, error: offerUpdErr } = await anonClient
    .from('offers')
    .update({ status: 'accepted' })
    .eq('phone', markerPhone)
    .select();
  record(
    '[Anon] Block UPDATE on offers',
    isBlocked(offerUpdErr, offerUpd),
    offerUpdErr ? offerUpdErr.message : `Updated ${offerUpd?.length ?? 0} row(s)`
  );

  const { data: offerDel, error: offerDelErr } = await anonClient
    .from('offers')
    .delete()
    .eq('phone', markerPhone)
    .select();
  record(
    '[Anon] Block DELETE on offers',
    isBlocked(offerDelErr, offerDel),
    offerDelErr ? offerDelErr.message : `Deleted ${offerDel?.length ?? 0} row(s)`
  );

  const { data: appUpd, error: appUpdErr } = await anonClient
    .from('owner_applications')
    .update({ status: 'approved' })
    .eq('phone', markerPhone)
    .select();
  record(
    '[Anon] Block UPDATE on owner_applications',
    isBlocked(appUpdErr, appUpd),
    appUpdErr ? appUpdErr.message : `Updated ${appUpd?.length ?? 0} row(s)`
  );

  const { data: appDel, error: appDelErr } = await anonClient
    .from('owner_applications')
    .delete()
    .eq('phone', markerPhone)
    .select();
  record(
    '[Anon] Block DELETE on owner_applications',
    isBlocked(appDelErr, appDel),
    appDelErr ? appDelErr.message : `Deleted ${appDel?.length ?? 0} row(s)`
  );

  const { data: contactUpd, error: contactUpdErr } = await anonClient
    .from('contacts')
    .update({ opted_out: true })
    .eq('phone', markerPhone)
    .select();
  record(
    '[Anon] Block UPDATE on contacts',
    isBlocked(contactUpdErr, contactUpd),
    contactUpdErr ? contactUpdErr.message : `Updated ${contactUpd?.length ?? 0} row(s)`
  );

  const { data: contactDel, error: contactDelErr } = await anonClient
    .from('contacts')
    .delete()
    .eq('phone', markerPhone)
    .select();
  record(
    '[Anon] Block DELETE on contacts',
    isBlocked(contactDelErr, contactDel),
    contactDelErr ? contactDelErr.message : `Deleted ${contactDel?.length ?? 0} row(s)`
  );

  // 4. Cannot update or delete cars, discounts, or car_floor_prices
  const { data: carsUpd, error: carsUpdErr } = await anonClient
    .from('cars')
    .update({ price_daily: 99999 })
    .eq('id', sampleCarId)
    .select();
  record(
    '[Anon] Block UPDATE on cars',
    isBlocked(carsUpdErr, carsUpd),
    carsUpdErr ? carsUpdErr.message : `Updated ${carsUpd?.length ?? 0} row(s)`
  );

  const { data: carsDel, error: carsDelErr } = await anonClient
    .from('cars')
    .delete()
    .eq('id', sampleCarId)
    .select();
  record(
    '[Anon] Block DELETE on cars',
    isBlocked(carsDelErr, carsDel),
    carsDelErr ? carsDelErr.message : `Deleted ${carsDel?.length ?? 0} row(s)`
  );

  const { data: discUpd, error: discUpdErr } = await anonClient
    .from('discounts')
    .update({ active: false })
    .neq('id', dummyUuid)
    .select();
  record(
    '[Anon] Block UPDATE on discounts',
    isBlocked(discUpdErr, discUpd),
    discUpdErr ? discUpdErr.message : `Updated ${discUpd?.length ?? 0} row(s)`
  );

  const { data: discDel, error: discDelErr } = await anonClient
    .from('discounts')
    .delete()
    .neq('id', dummyUuid)
    .select();
  record(
    '[Anon] Block DELETE on discounts',
    isBlocked(discDelErr, discDel),
    discDelErr ? discDelErr.message : `Deleted ${discDel?.length ?? 0} row(s)`
  );

  const { data: floorUpd, error: floorUpdErr } = await anonClient
    .from('car_floor_prices')
    .update({ min_price_daily: 1 })
    .eq('car_id', sampleCarId)
    .select();
  record(
    '[Anon] Block UPDATE on car_floor_prices',
    isBlocked(floorUpdErr, floorUpd),
    floorUpdErr ? floorUpdErr.message : `Updated ${floorUpd?.length ?? 0} row(s)`
  );

  const { data: floorDel, error: floorDelErr } = await anonClient
    .from('car_floor_prices')
    .delete()
    .eq('car_id', sampleCarId)
    .select();
  record(
    '[Anon] Block DELETE on car_floor_prices',
    isBlocked(floorDelErr, floorDel),
    floorDelErr ? floorDelErr.message : `Deleted ${floorDel?.length ?? 0} row(s)`
  );

  // 5 & 6. Storage checks: cannot upload to car-photos, can upload valid PNG to owner-photos (UUID folder), cannot read/list/upload invalid files to owner-photos
  const sampleBlob = new Blob([`rls-check-${runId}`], { type: 'text/plain' });
  const pngBlob = new Blob([TINY_PNG_BYTES], { type: 'image/png' });
  const pdfBlob = new Blob(['%PDF-1.4\n'], { type: 'application/pdf' });

  const { error: carUploadErr } = await anonClient.storage
    .from('car-photos')
    .upload(`rls-check-${runId}.txt`, sampleBlob);
  record(
    '[Anon] Block UPLOAD to car-photos',
    Boolean(carUploadErr),
    carUploadErr ? carUploadErr.message : 'Unexpectedly allowed upload to car-photos'
  );

  const { data: ownerUploadData, error: ownerUploadErr } = await anonClient.storage
    .from('owner-photos')
    .upload(ownerPhotoPath, pngBlob, { contentType: 'image/png' });
  record(
    '[Anon] Allow UPLOAD of image/png to owner-photos under UUID folder',
    !ownerUploadErr && Boolean(ownerUploadData?.path),
    ownerUploadErr ? ownerUploadErr.message : `Uploaded ${ownerUploadData?.path}`
  );

  const { error: ownerPdfErr } = await anonClient.storage
    .from('owner-photos')
    .upload(`${randomUUID()}/rls-check-${runId}.pdf`, pdfBlob, { contentType: 'application/pdf' });
  record(
    '[Anon] Block UPLOAD of disallowed PDF/extension to owner-photos',
    Boolean(ownerPdfErr),
    ownerPdfErr ? ownerPdfErr.message : 'Unexpectedly allowed PDF upload to owner-photos'
  );

  const { data: ownerListData, error: ownerListErr } = await anonClient.storage
    .from('owner-photos')
    .list('', { limit: 10 });
  const { data: ownerDownloadData, error: ownerDownloadErr } = await anonClient.storage
    .from('owner-photos')
    .download(ownerPhotoPath);

  record(
    '[Anon] Block READ/LIST from owner-photos',
    isBlocked(ownerListErr, ownerListData) && (Boolean(ownerDownloadErr) || !ownerDownloadData),
    `list=${ownerListErr ? ownerListErr.message : `${ownerListData?.length ?? 0} item(s)`}, download=${
      ownerDownloadErr ? ownerDownloadErr.message : 'unexpectedly succeeded'
    }`
  );

  return { sampleCarId, sampleCarDailyPrice, ownerPhotoPath, dummyUuid };
}

async function runNonAdminUserChecks(
  runId: number,
  sampleCarId: string,
  ownerPhotoPath: string,
  dummyUuid: string,
  markerTag: string
) {
  if (!secretKey) {
    record(
      '[Non-Admin] Create temporary non-admin user',
      false,
      'Missing SUPABASE_SERVICE_ROLE_KEY in .env.local'
    );
    return;
  }

  const serviceClient = createClient<Database>(supabaseUrl!, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const tempEmail = `rls-nonadmin-${runId}@example.com`;
  const tempPassword = randomBytes(18).toString('base64url');
  let tempUserId: string | null = null;

  try {
    const { data: created, error: createErr } = await serviceClient.auth.admin.createUser({
      email: tempEmail,
      password: tempPassword,
      email_confirm: true,
      app_metadata: {},
    });

    if (createErr || !created.user) {
      record(
        '[Non-Admin] Create temporary non-admin user',
        false,
        createErr?.message ?? 'Failed to create temporary user'
      );
      return;
    }

    tempUserId = created.user.id;
    const nonAdminClient = makePublishableClient();
    const { error: signInErr } = await nonAdminClient.auth.signInWithPassword({
      email: tempEmail,
      password: tempPassword,
    });

    record(
      '[Non-Admin] Sign in temporary user with publishable key',
      !signInErr,
      signInErr ? signInErr.message : `Signed in temporary user (${tempUserId})`
    );
    if (signInErr) return;

    const { data: floorRead, error: floorReadErr } = await nonAdminClient
      .from('car_floor_prices')
      .select('*')
      .limit(5);
    record(
      '[Non-Admin] Block SELECT on car_floor_prices',
      isBlocked(floorReadErr, floorRead),
      floorReadErr ? floorReadErr.message : `Returned ${floorRead?.length ?? 0} row(s)`
    );

    const { data: offersRead, error: offersReadErr } = await nonAdminClient
      .from('offers')
      .select('*')
      .limit(5);
    record(
      '[Non-Admin] Block SELECT on offers',
      isBlocked(offersReadErr, offersRead),
      offersReadErr ? offersReadErr.message : `Returned ${offersRead?.length ?? 0} row(s)`
    );

    const { data: offersUpd, error: offersUpdErr } = await nonAdminClient
      .from('offers')
      .update({ status: 'accepted', admin_note: 'tampered' })
      .neq('id', dummyUuid)
      .select();
    record(
      '[Non-Admin] Block UPDATE on offers',
      isBlocked(offersUpdErr, offersUpd),
      offersUpdErr ? offersUpdErr.message : `Updated ${offersUpd?.length ?? 0} row(s)`
    );

    const { data: appsRead, error: appsReadErr } = await nonAdminClient
      .from('owner_applications')
      .select('*')
      .limit(5);
    record(
      '[Non-Admin] Block SELECT on owner_applications',
      isBlocked(appsReadErr, appsRead),
      appsReadErr ? appsReadErr.message : `Returned ${appsRead?.length ?? 0} row(s)`
    );

    const { data: appsUpd, error: appsUpdErr } = await nonAdminClient
      .from('owner_applications')
      .update({ status: 'approved', admin_note: 'tampered' })
      .neq('id', dummyUuid)
      .select();
    record(
      '[Non-Admin] Block UPDATE on owner_applications',
      isBlocked(appsUpdErr, appsUpd),
      appsUpdErr ? appsUpdErr.message : `Updated ${appsUpd?.length ?? 0} row(s)`
    );

    const { data: nonAdminSigned, error: nonAdminSignedErr } = await nonAdminClient.storage
      .from('owner-photos')
      .createSignedUrl(ownerPhotoPath, 60);
    record(
      '[Non-Admin] Block createSignedUrl on owner-photos',
      Boolean(nonAdminSignedErr) || !nonAdminSigned?.signedUrl,
      nonAdminSignedErr
        ? nonAdminSignedErr.message
        : `Unexpectedly created signed URL`
    );

    const { data: contactsRead, error: contactsReadErr } = await nonAdminClient
      .from('contacts')
      .select('*')
      .limit(5);
    record(
      '[Non-Admin] Block SELECT on contacts',
      isBlocked(contactsReadErr, contactsRead),
      contactsReadErr ? contactsReadErr.message : `Returned ${contactsRead?.length ?? 0} row(s)`
    );

    const { data: contactsUpd, error: contactsUpdErr } = await nonAdminClient
      .from('contacts')
      .update({ opted_out: false, name: 'Tampered' })
      .neq('id', dummyUuid)
      .select();
    record(
      '[Non-Admin] Block UPDATE on contacts',
      isBlocked(contactsUpdErr, contactsUpd),
      contactsUpdErr ? contactsUpdErr.message : `Updated ${contactsUpd?.length ?? 0} row(s)`
    );

    const { data: contactsDel, error: contactsDelErr } = await nonAdminClient
      .from('contacts')
      .delete()
      .neq('id', dummyUuid)
      .select();
    record(
      '[Non-Admin] Block DELETE on contacts',
      isBlocked(contactsDelErr, contactsDel),
      contactsDelErr ? contactsDelErr.message : `Deleted ${contactsDel?.length ?? 0} row(s)`
    );

    const { data: carsUpd, error: carsUpdErr } = await nonAdminClient
      .from('cars')
      .update({ price_daily: 99999 })
      .eq('id', sampleCarId)
      .select();
    record(
      '[Non-Admin] Block UPDATE on cars',
      isBlocked(carsUpdErr, carsUpd),
      carsUpdErr ? carsUpdErr.message : `Updated ${carsUpd?.length ?? 0} row(s)`
    );

    const { data: driverColsUpd, error: driverColsUpdErr } = await nonAdminClient
      .from('cars')
      .update({
        driver_available: true,
        driver_price_daily: 999,
        self_drive_available: false,
      })
      .eq('id', sampleCarId)
      .select();
    record(
      '[Non-Admin] Block UPDATE on cars driver fields',
      isBlocked(driverColsUpdErr, driverColsUpd),
      driverColsUpdErr ? driverColsUpdErr.message : `Updated ${driverColsUpd?.length ?? 0} row(s)`
    );

    const { data: carsDel, error: carsDelErr } = await nonAdminClient
      .from('cars')
      .delete()
      .eq('id', sampleCarId)
      .select();
    record(
      '[Non-Admin] Block DELETE on cars',
      isBlocked(carsDelErr, carsDel),
      carsDelErr ? carsDelErr.message : `Deleted ${carsDel?.length ?? 0} row(s)`
    );

    const { data: discIns, error: discInsErr } = await nonAdminClient
      .from('discounts')
      .insert({
        title: `${markerTag} NonAdmin Discount`,
        code: null,
        type: 'percent',
        value: 10,
        applies_to: 'all',
        target: null,
        active: true,
      })
      .select();
    record(
      '[Non-Admin] Block INSERT on discounts',
      isBlocked(discInsErr, discIns),
      discInsErr ? discInsErr.message : `Inserted ${discIns?.length ?? 0} row(s)`
    );

    const { data: discUpd, error: discUpdErr } = await nonAdminClient
      .from('discounts')
      .update({ active: false })
      .neq('id', dummyUuid)
      .select();
    record(
      '[Non-Admin] Block UPDATE on discounts',
      isBlocked(discUpdErr, discUpd),
      discUpdErr ? discUpdErr.message : `Updated ${discUpd?.length ?? 0} row(s)`
    );

    const { data: discDel, error: discDelErr } = await nonAdminClient
      .from('discounts')
      .delete()
      .neq('id', dummyUuid)
      .select();
    record(
      '[Non-Admin] Block DELETE on discounts',
      isBlocked(discDelErr, discDel),
      discDelErr ? discDelErr.message : `Deleted ${discDel?.length ?? 0} row(s)`
    );

    const { data: floorUpd, error: floorUpdErr } = await nonAdminClient
      .from('car_floor_prices')
      .update({ min_price_daily: 1 })
      .eq('car_id', sampleCarId)
      .select();
    record(
      '[Non-Admin] Block UPDATE on car_floor_prices',
      isBlocked(floorUpdErr, floorUpd),
      floorUpdErr ? floorUpdErr.message : `Updated ${floorUpd?.length ?? 0} row(s)`
    );

    const { data: floorDel, error: floorDelErr } = await nonAdminClient
      .from('car_floor_prices')
      .delete()
      .eq('car_id', sampleCarId)
      .select();
    record(
      '[Non-Admin] Block DELETE on car_floor_prices',
      isBlocked(floorDelErr, floorDel),
      floorDelErr ? floorDelErr.message : `Deleted ${floorDel?.length ?? 0} row(s)`
    );

    const sampleBlob = new Blob([`rls-nonadmin-${runId}`], { type: 'text/plain' });
    const { error: carUploadErr } = await nonAdminClient.storage
      .from('car-photos')
      .upload(`rls-nonadmin-${runId}.txt`, sampleBlob);
    record(
      '[Non-Admin] Block UPLOAD to car-photos',
      Boolean(carUploadErr),
      carUploadErr ? carUploadErr.message : 'Unexpectedly allowed upload to car-photos'
    );
  } finally {
    if (tempUserId) {
      const { error: delUserErr } = await serviceClient.auth.admin.deleteUser(tempUserId);
      if (delUserErr) {
        console.warn(`Warning: failed to delete temporary user (${tempUserId}): ${delUserErr.message}`);
      } else {
        console.log(`Deleted temporary non-admin user (${tempUserId}).`);
      }
    }
  }
}

async function runAdminUserChecks(runId: number, sampleCarId: string, markerTag: string) {
  if (!adminEmail || !adminPassword) {
    record(
      '[Admin] Sign in admin user',
      false,
      'Missing ADMIN_EMAIL or ADMIN_PASSWORD in .env.local'
    );
    return;
  }

  const serviceClient = secretKey
    ? createClient<Database>(supabaseUrl!, secretKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      })
    : null;
  const adminAuthClient = makePublishableClient();
  const { data: authData, error: signInErr } = await adminAuthClient.auth.signInWithPassword({
    email: adminEmail,
    password: adminPassword,
  });

  record(
    '[Admin] Sign in admin user with publishable key',
    !signInErr && Boolean(authData.user),
    signInErr ? signInErr.message : `Signed in admin (${authData.user?.id})`
  );
  if (signInErr) return;

  const { data: floorRows, error: floorErr } = await adminAuthClient
    .from('car_floor_prices')
    .select('car_id, min_price_daily');
  record(
    '[Admin] Allow SELECT on all car_floor_prices rows',
    !floorErr && Array.isArray(floorRows) && floorRows.length >= 16,
    floorErr ? floorErr.message : `Returned ${floorRows?.length ?? 0} row(s)`
  );

  // Create a clean temporary offer row so admin SELECT & UPDATE checks always run & clean up
  let tempOfferId: string | null = null;
  const adminPhone = `97${String(runId).slice(-8)}`;
  const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date()
  );
  const twoDaysLater = new Date(Date.parse(`${todayIst}T00:00:00Z`) + 2 * 86400000)
    .toISOString()
    .slice(0, 10);

  try {
    const { data: seedOffer } = await makePublishableClient().rpc('submit_offer', {
      p_car_slug: sampleCarId,
      p_name: `${markerTag} Admin Check`,
      p_phone: adminPhone,
      p_start_date: todayIst,
      p_end_date: twoDaysLater,
      p_offered_price: 500,
      p_honeypot: '',
    });
    tempOfferId = Array.isArray(seedOffer) ? seedOffer[0]?.offer_id ?? null : null;

    const { data: offerRows, error: offerErr } = await adminAuthClient
      .from('offers')
      .select('id, car_id, listed_price, below_floor, admin_note, status')
      .limit(5);
    record(
      '[Admin] Allow SELECT on offers (including below_floor)',
      !offerErr && Array.isArray(offerRows) && offerRows.length > 0,
      offerErr ? offerErr.message : `Returned ${offerRows?.length ?? 0} row(s)`
    );

    if (tempOfferId) {
      const { data: updatedOffer, error: offerUpdErr } = await adminAuthClient
        .from('offers')
        .update({
          status: 'accepted',
          admin_note: `${markerTag} Verified by admin check`,
        })
        .eq('id', tempOfferId)
        .select('id, status, admin_note')
        .single();

      record(
        '[Admin] Allow UPDATE on offers (status + admin_note)',
        !offerUpdErr &&
          updatedOffer?.status === 'accepted' &&
          updatedOffer?.admin_note === `${markerTag} Verified by admin check`,
        offerUpdErr ? offerUpdErr.message : `Updated offer ${tempOfferId}`
      );
    }
  } finally {
    if (tempOfferId && serviceClient) {
      await serviceClient.from('offers').delete().eq('id', tempOfferId);
    }
  }

  // Create a clean temporary owner application + photo so admin SELECT, signed URL, UPDATE, and DELETE + storage delete are always verified
  const adminAppFolder = randomUUID();
  const adminAppPhotoPath = `${adminAppFolder}/rls-check-admin-${runId}.png`;
  let tempAppId: string | null = null;
  const appTestPhone = `94${String(runId).slice(-8)}`;

  try {
    const anonClient = makePublishableClient();
    const { error: adminPhotoSeedErr } = await anonClient.storage
      .from('owner-photos')
      .upload(adminAppPhotoPath, new Blob([TINY_PNG_BYTES], { type: 'image/png' }), {
        contentType: 'image/png',
      });

    if (!adminPhotoSeedErr) {
      const { data: createdAppId } = await anonClient.rpc('submit_owner_application', {
        p_upload_folder: adminAppFolder,
        p_owner_name: `${markerTag} Admin App Check`,
        p_phone: appTestPhone,
        p_car_model: 'Maruti Baleno Alpha',
        p_year: 2022,
        p_expected_price: 1800,
        p_city: 'Nizampet',
        p_note: 'RLS admin verification fixture',
        p_photo_paths: [adminAppPhotoPath],
        p_consent: true,
        p_honeypot: '',
      });
      tempAppId = typeof createdAppId === 'string' ? createdAppId : null;
    }

    const { data: appRows, error: appErr } = await adminAuthClient
      .from('owner_applications')
      .select('id, owner_name, city, status, photo_urls')
      .limit(5);
    record(
      '[Admin] Allow SELECT on owner_applications',
      !appErr && Array.isArray(appRows) && appRows.length > 0,
      appErr ? appErr.message : `Returned ${appRows?.length ?? 0} row(s)`
    );

    const { data: signedPhotoData, error: signedPhotoErr } = await adminAuthClient.storage
      .from('owner-photos')
      .createSignedUrl(adminAppPhotoPath, 60);
    record(
      '[Admin] Allow createSignedUrl (60s) on owner-photos',
      !signedPhotoErr && Boolean(signedPhotoData?.signedUrl),
      signedPhotoErr ? signedPhotoErr.message : 'Generated 60s signed URL'
    );

    if (tempAppId) {
      const { data: updatedApp, error: appUpdErr } = await adminAuthClient
        .from('owner_applications')
        .update({
          status: 'approved',
          admin_note: `${markerTag} Verified by admin check`,
        })
        .eq('id', tempAppId)
        .select('id, status, admin_note')
        .single();
      record(
        '[Admin] Allow UPDATE on owner_applications (status + admin_note)',
        !appUpdErr &&
          updatedApp?.status === 'approved' &&
          updatedApp?.admin_note === `${markerTag} Verified by admin check`,
        appUpdErr ? appUpdErr.message : `Updated application ${tempAppId}`
      );

      const { error: adminPhotoDelErr } = await adminAuthClient.storage
        .from('owner-photos')
        .remove([adminAppPhotoPath]);
      const { error: adminAppDelErr } = await adminAuthClient
        .from('owner_applications')
        .delete()
        .eq('id', tempAppId);

      const deletedCleanly = !adminPhotoDelErr && !adminAppDelErr;
      if (deletedCleanly) tempAppId = null;

      record(
        '[Admin] Allow DELETE on owner_applications and owner-photos',
        deletedCleanly,
        adminPhotoDelErr?.message ||
          adminAppDelErr?.message ||
          `Deleted application and photo ${adminAppPhotoPath}`
      );
    }
  } finally {
    if (tempAppId && serviceClient) {
      await serviceClient.from('owner_applications').delete().eq('id', tempAppId);
    }
    if (serviceClient) {
      await serviceClient.storage.from('owner-photos').remove([adminAppPhotoPath]);
    }
  }

  // Admin can create/insert, read, update, export (consented only), and delete a contact
  const adminContactPhone = `91${String(runId).slice(-8)}`;
  let createdContactId: string | null = null;
  try {
    const { data: insertedContact, error: insContactErr } = await adminAuthClient
      .from('contacts')
      .insert({
        name: `${markerTag} Admin Manual Contact`,
        phone: adminContactPhone,
        source: 'manual: RLS check',
        consent: true,
        opted_out: false,
      })
      .select('*')
      .single();

    createdContactId = insertedContact?.id ?? null;
    record(
      '[Admin] Allow INSERT on contacts',
      !insContactErr && Boolean(createdContactId),
      insContactErr ? insContactErr.message : `Created contact ${createdContactId}`
    );

    const { data: contactRows, error: contactErr } = await adminAuthClient
      .from('contacts')
      .select('*')
      .limit(10);
    record(
      '[Admin] Allow SELECT on contacts',
      !contactErr && Array.isArray(contactRows) && contactRows.length > 0,
      contactErr ? contactErr.message : `Returned ${contactRows?.length ?? 0} row(s)`
    );

    if (createdContactId) {
      const { data: updContact, error: updContactErr } = await adminAuthClient
        .from('contacts')
        .update({ opted_out: true, optout_requested: false })
        .eq('id', createdContactId)
        .select('id, consent, opted_out')
        .single();
      record(
        '[Admin] Allow UPDATE on contacts (opt-out toggle)',
        !updContactErr && updContact?.opted_out === true,
        updContactErr ? updContactErr.message : `Marked contact ${createdContactId} opted_out`
      );

      // Verify consented export filter excludes opted-out contact while allowing admin full export read
      const { data: exportRows, error: exportErr } = await adminAuthClient
        .from('contacts')
        .select('id, phone, consent, opted_out')
        .eq('consent', true)
        .eq('opted_out', false);
      const excludedOptedOut =
        !exportErr &&
        Array.isArray(exportRows) &&
        !exportRows.some((r) => r.id === createdContactId);
      record(
        '[Admin] Consented contact export excludes opted_out rows',
        excludedOptedOut,
        exportErr ? exportErr.message : `Exported ${exportRows?.length ?? 0} active consented row(s)`
      );

      const { error: delContactErr } = await adminAuthClient
        .from('contacts')
        .delete()
        .eq('id', createdContactId);
      if (!delContactErr) createdContactId = null;
      record(
        '[Admin] Allow DELETE on contacts',
        !delContactErr,
        delContactErr ? delContactErr.message : `Deleted contact ${adminContactPhone}`
      );
    }
  } finally {
    if (createdContactId && serviceClient) {
      await serviceClient.from('contacts').delete().eq('id', createdContactId);
    }
  }

  // Admin can update a car (including driver fields) and revert the change cleanly
  const { data: origCar, error: origErr } = await adminAuthClient
    .from('cars')
    .select(
      'id, tagline, driver_available, driver_price_daily, driver_price_weekly, driver_price_monthly, self_drive_available'
    )
    .eq('id', sampleCarId)
    .single();

  if (origErr || !origCar) {
    record(
      '[Admin] Allow UPDATE on cars (and revert)',
      false,
      origErr?.message ?? 'Target car not found'
    );
    return;
  }

  const tempTagline = `${origCar.tagline} [RLS_CHECK]`;
  try {
    const { data: updatedCar, error: updErr } = await adminAuthClient
      .from('cars')
      .update({
        tagline: tempTagline,
        driver_available: true,
        driver_price_daily: 2599,
        driver_price_weekly: 2299,
        driver_price_monthly: 1999,
        self_drive_available: origCar.self_drive_available,
      })
      .eq('id', sampleCarId)
      .select('id, tagline, driver_available, driver_price_daily, driver_price_weekly, driver_price_monthly')
      .single();

    const updatedOk =
      !updErr &&
      updatedCar?.tagline === tempTagline &&
      updatedCar?.driver_available === true &&
      updatedCar?.driver_price_daily === 2599;
    record(
      '[Admin] Allow UPDATE on cars & driver fields',
      updatedOk,
      updErr ? updErr.message : `Updated tagline & driver fields on ${sampleCarId}`
    );
  } finally {
    const { error: revertErr } = await adminAuthClient
      .from('cars')
      .update({
        tagline: origCar.tagline,
        driver_available: origCar.driver_available,
        driver_price_daily: origCar.driver_price_daily,
        driver_price_weekly: origCar.driver_price_weekly,
        driver_price_monthly: origCar.driver_price_monthly,
        self_drive_available: origCar.self_drive_available,
      })
      .eq('id', sampleCarId);

    record(
      '[Admin] Revert car & driver field updates',
      !revertErr,
      revertErr ? revertErr.message : `Reverted ${sampleCarId}`
    );
  }

  // Admin can create, edit, and delete a discount
  const adminDiscCode = `RLSADM${String(Date.now()).slice(-5)}`;
  let createdDiscId: string | null = null;
  try {
    const { data: createdDisc, error: discCreateErr } = await adminAuthClient
      .from('discounts')
      .insert({
        title: '[RLS_CHECK] Admin Discount',
        code: adminDiscCode,
        type: 'percent',
        value: 15,
        applies_to: 'all',
        target: null,
        active: true,
      })
      .select('id, title, code, value')
      .single();

    createdDiscId = createdDisc?.id ?? null;
    record(
      '[Admin] Allow INSERT on discounts',
      !discCreateErr && Boolean(createdDiscId),
      discCreateErr ? discCreateErr.message : `Created discount ${createdDiscId}`
    );

    if (createdDiscId) {
      const { data: updatedDisc, error: discEditErr } = await adminAuthClient
        .from('discounts')
        .update({ value: 20, active: false })
        .eq('id', createdDiscId)
        .select('id, value, active')
        .single();

      record(
        '[Admin] Allow UPDATE on discounts',
        !discEditErr && Number(updatedDisc?.value) === 20 && updatedDisc?.active === false,
        discEditErr ? discEditErr.message : `Updated discount ${createdDiscId}`
      );
    }
  } finally {
    if (createdDiscId) {
      const { error: discDelErr } = await adminAuthClient
        .from('discounts')
        .delete()
        .eq('id', createdDiscId);
      record(
        '[Admin] Allow DELETE on discounts',
        !discDelErr,
        discDelErr ? discDelErr.message : `Deleted discount ${createdDiscId}`
      );
    }
  }
}

async function runCouponAndDiscountSecrecyChecks(
  runId: number,
  sampleCarId: string,
  otherCarId: string,
  markerTag: string
) {
  if (!secretKey) {
    record(
      '[Coupons] Seed temporary coupon fixtures',
      false,
      'Missing SUPABASE_SERVICE_ROLE_KEY in .env.local'
    );
    return;
  }

  const serviceClient = createClient<Database>(supabaseUrl!, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  const anonClient = makePublishableClient();

  const validCode = `RLSVALID${String(runId).slice(-5)}`;
  const expiredCode = `RLSEXP${String(runId).slice(-5)}`;
  const now = Date.now();
  const yesterdayIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const twoDaysAgoIso = new Date(now - 48 * 60 * 60 * 1000).toISOString();
  const tomorrowIso = new Date(now + 24 * 60 * 60 * 1000).toISOString();

  const createdIds: string[] = [];

  try {
    const { data: inserted, error: seedErr } = await serviceClient
      .from('discounts')
      .insert([
        {
          title: `${markerTag} Valid Coupon`,
          code: validCode,
          type: 'percent',
          value: 15,
          applies_to: 'car',
          target: sampleCarId,
          starts_at: yesterdayIso,
          ends_at: tomorrowIso,
          active: true,
        },
        {
          title: `${markerTag} Expired Coupon`,
          code: expiredCode,
          type: 'percent',
          value: 20,
          applies_to: 'all',
          target: null,
          starts_at: twoDaysAgoIso,
          ends_at: yesterdayIso,
          active: true,
        },
      ])
      .select('id');

    for (const row of inserted ?? []) {
      createdIds.push(row.id);
    }

    if (seedErr || createdIds.length < 2) {
      record(
        '[Coupons] Seed temporary coupon fixtures',
        false,
        seedErr?.message ?? 'Failed to insert coupon test fixtures'
      );
      return;
    }

    // Anon cannot list coded discounts
    const { data: anonDiscounts, error: anonDiscErr } = await anonClient
      .from('discounts')
      .select('id, title, code');
    const exposedCodes = (anonDiscounts ?? []).filter((d) => d.code !== null);
    record(
      '[Anon] Cannot list coded discounts',
      !anonDiscErr && exposedCodes.length === 0,
      anonDiscErr
        ? anonDiscErr.message
        : `Returned ${anonDiscounts?.length ?? 0} row(s), ${exposedCodes.length} with code`
    );

    // validate_coupon returns title, type, value for valid active code + matching car (case-insensitive)
    const { data: validRpc, error: validRpcErr } = await anonClient.rpc('validate_coupon', {
      p_code: validCode.toLowerCase(),
      p_car_slug: sampleCarId,
    });
    record(
      '[Anon] validate_coupon returns result for valid code',
      !validRpcErr &&
        Array.isArray(validRpc) &&
        validRpc.length === 1 &&
        validRpc[0].title === `${markerTag} Valid Coupon` &&
        validRpc[0].type === 'percent' &&
        Number(validRpc[0].value) === 15,
      validRpcErr ? validRpcErr.message : `Returned ${JSON.stringify(validRpc)}`
    );

    // validate_coupon returns nothing for invalid code
    const { data: invalidRpc, error: invalidRpcErr } = await anonClient.rpc('validate_coupon', {
      p_code: 'NO_SUCH_COUPON_XYZ',
      p_car_slug: sampleCarId,
    });
    record(
      '[Anon] validate_coupon returns nothing for invalid code',
      !invalidRpcErr && Array.isArray(invalidRpc) && invalidRpc.length === 0,
      invalidRpcErr ? invalidRpcErr.message : `Returned ${invalidRpc?.length ?? 0} row(s)`
    );

    // validate_coupon returns nothing for expired code
    const { data: expiredRpc, error: expiredRpcErr } = await anonClient.rpc('validate_coupon', {
      p_code: expiredCode,
      p_car_slug: sampleCarId,
    });
    record(
      '[Anon] validate_coupon returns nothing for expired code',
      !expiredRpcErr && Array.isArray(expiredRpc) && expiredRpc.length === 0,
      expiredRpcErr ? expiredRpcErr.message : `Returned ${expiredRpc?.length ?? 0} row(s)`
    );

    // validate_coupon returns nothing for non-matching car
    if (otherCarId && otherCarId !== sampleCarId) {
      const { data: wrongCarRpc, error: wrongCarRpcErr } = await anonClient.rpc(
        'validate_coupon',
        {
          p_code: validCode,
          p_car_slug: otherCarId,
        }
      );
      record(
        '[Anon] validate_coupon returns nothing for non-matching car',
        !wrongCarRpcErr && Array.isArray(wrongCarRpc) && wrongCarRpc.length === 0,
        wrongCarRpcErr ? wrongCarRpcErr.message : `Returned ${wrongCarRpc?.length ?? 0} row(s)`
      );
    }
  } finally {
    if (createdIds.length > 0) {
      await serviceClient.from('discounts').delete().in('id', createdIds);
    }
  }
}

async function runBargainOfferChecks(
  runId: number,
  sampleCarId: string,
  sampleCarDailyPrice: number,
  markerTag: string
) {
  if (!secretKey) {
    record(
      '[Bargain] Setup temporary fixtures',
      false,
      'Missing SUPABASE_SERVICE_ROLE_KEY in .env.local'
    );
    return;
  }

  const serviceClient = createClient<Database>(supabaseUrl!, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  const anonClient = makePublishableClient();

  const istDatePlus = (days: number): string => {
    const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
      new Date()
    );
    const utc = new Date(Date.parse(`${todayIst}T00:00:00Z`) + days * 86400000);
    return utc.toISOString().slice(0, 10);
  };

  const pickupDate = istDatePlus(1);
  const returnDate = istDatePlus(3);
  const pastDate = istDatePlus(-2);
  const validPhone = `98${String(runId).slice(-8)}`;
  const invalidPhoneTestMobile = `96${String(runId).slice(-8)}`;
  const unavailCarId = `rls-unavail-${runId}`;
  const createdOfferIds: string[] = [];

  try {
    // Seed temporary unavailable car so we never toggle real fleet availability
    const { error: unavailSeedErr } = await serviceClient.from('cars').insert({
      id: unavailCarId,
      slug: unavailCarId,
      name: `${markerTag} Unavailable Car`,
      category: 'Hatchbacks',
      tagline: 'Temporary RLS fixture',
      seats: 5,
      fuel: 'Petrol',
      gearbox: 'Manual',
      transmission: 'Manual',
      fuel_type: 'Petrol',
      mileage: '20 km/l',
      kilometer_limit: 'Unlimited Kms',
      pickup: 'Nizampet Hub',
      hourly_rate: 150,
      price_daily: 1500,
      price_weekly: 1350,
      price_monthly: 1100,
      available: false,
      sort_order: 999,
      image_url: 'https://example.com/placeholder.jpg',
      gallery_urls: [],
      included: [],
      faqs: [],
    });

    if (unavailSeedErr) {
      record(
        '[Bargain] Seed temporary unavailable car',
        false,
        unavailSeedErr.message
      );
      return;
    }

    // 1. Valid offer via submit_offer (offer intentionally below typical floor to verify secrecy)
    const lowOfferPrice = Math.min(500, Math.max(1, sampleCarDailyPrice - 100));
    const { data: validOfferData, error: validOfferErr } = await anonClient.rpc('submit_offer', {
      p_car_slug: sampleCarId,
      p_name: `${markerTag} Offer 1`,
      p_phone: validPhone,
      p_start_date: pickupDate,
      p_end_date: returnDate,
      p_offered_price: lowOfferPrice,
      p_honeypot: '',
    });

    const firstRow = Array.isArray(validOfferData) ? validOfferData[0] : null;
    if (firstRow?.offer_id) createdOfferIds.push(firstRow.offer_id);

    record(
      '[Anon] submit_offer succeeds for valid offer',
      !validOfferErr && Boolean(firstRow?.offer_id) && firstRow?.offered_price === lowOfferPrice,
      validOfferErr ? validOfferErr.message : `Created offer ${firstRow?.offer_id}`
    );

    // Response secrecy check: never expose floor price or below_floor flag
    const serialized = JSON.stringify(validOfferData ?? {});
    const leaksFloor =
      !firstRow ||
      'below_floor' in firstRow ||
      'min_price_daily' in firstRow ||
      'floor_price' in firstRow ||
      serialized.includes('below_floor') ||
      serialized.includes('min_price_daily');
    record(
      '[Anon] submit_offer response never exposes floor price or below_floor flag',
      !validOfferErr && !leaksFloor,
      leaksFloor ? `Leaked floor field in ${serialized}` : `Clean keys: ${Object.keys(firstRow ?? {}).join(', ')}`
    );

    // 2. Invalid input checks
    const { error: badPhoneErr } = await anonClient.rpc('submit_offer', {
      p_car_slug: sampleCarId,
      p_name: `${markerTag} BadPhone`,
      p_phone: '12345',
      p_start_date: pickupDate,
      p_end_date: returnDate,
      p_offered_price: lowOfferPrice,
      p_honeypot: '',
    });
    record(
      '[Anon] submit_offer rejects invalid phone',
      Boolean(badPhoneErr),
      badPhoneErr ? badPhoneErr.message : 'Unexpectedly accepted invalid phone'
    );

    const { error: pastDateErr } = await anonClient.rpc('submit_offer', {
      p_car_slug: sampleCarId,
      p_name: `${markerTag} PastDate`,
      p_phone: invalidPhoneTestMobile,
      p_start_date: pastDate,
      p_end_date: returnDate,
      p_offered_price: lowOfferPrice,
      p_honeypot: '',
    });
    record(
      '[Anon] submit_offer rejects past pickup date',
      Boolean(pastDateErr),
      pastDateErr ? pastDateErr.message : 'Unexpectedly accepted past date'
    );

    const { error: highPriceErr } = await anonClient.rpc('submit_offer', {
      p_car_slug: sampleCarId,
      p_name: `${markerTag} HighPrice`,
      p_phone: invalidPhoneTestMobile,
      p_start_date: pickupDate,
      p_end_date: returnDate,
      p_offered_price: sampleCarDailyPrice + 500,
      p_honeypot: '',
    });
    record(
      '[Anon] submit_offer rejects price above listed daily price',
      Boolean(highPriceErr),
      highPriceErr ? highPriceErr.message : 'Unexpectedly accepted price above daily rate'
    );

    const { error: honeypotErr } = await anonClient.rpc('submit_offer', {
      p_car_slug: sampleCarId,
      p_name: `${markerTag} Bot`,
      p_phone: invalidPhoneTestMobile,
      p_start_date: pickupDate,
      p_end_date: returnDate,
      p_offered_price: lowOfferPrice,
      p_honeypot: 'http://spam-bot.example',
    });
    record(
      '[Anon] submit_offer rejects non-empty honeypot',
      Boolean(honeypotErr),
      honeypotErr ? honeypotErr.message : 'Unexpectedly accepted filled honeypot'
    );

    const { error: unavailErr } = await anonClient.rpc('submit_offer', {
      p_car_slug: unavailCarId,
      p_name: `${markerTag} Unavailable`,
      p_phone: invalidPhoneTestMobile,
      p_start_date: pickupDate,
      p_end_date: returnDate,
      p_offered_price: 1000,
      p_honeypot: '',
    });
    record(
      '[Anon] submit_offer rejects unavailable car',
      Boolean(unavailErr),
      unavailErr ? unavailErr.message : 'Unexpectedly accepted offer for unavailable car'
    );

    // 3. Rate limit check: offer 2 & 3 succeed, 4th offer from same phone within 1 hour fails
    const { data: offer2Data, error: offer2Err } = await anonClient.rpc('submit_offer', {
      p_car_slug: sampleCarId,
      p_name: `${markerTag} Offer 2`,
      p_phone: validPhone,
      p_start_date: pickupDate,
      p_end_date: returnDate,
      p_offered_price: lowOfferPrice,
      p_honeypot: '',
    });
    if (Array.isArray(offer2Data) && offer2Data[0]?.offer_id) {
      createdOfferIds.push(offer2Data[0].offer_id);
    }

    const { data: offer3Data, error: offer3Err } = await anonClient.rpc('submit_offer', {
      p_car_slug: sampleCarId,
      p_name: `${markerTag} Offer 3`,
      p_phone: validPhone,
      p_start_date: pickupDate,
      p_end_date: returnDate,
      p_offered_price: lowOfferPrice,
      p_honeypot: '',
    });
    if (Array.isArray(offer3Data) && offer3Data[0]?.offer_id) {
      createdOfferIds.push(offer3Data[0].offer_id);
    }

    const { data: offer4Data, error: offer4Err } = await anonClient.rpc('submit_offer', {
      p_car_slug: sampleCarId,
      p_name: `${markerTag} Offer 4`,
      p_phone: validPhone,
      p_start_date: pickupDate,
      p_end_date: returnDate,
      p_offered_price: lowOfferPrice,
      p_honeypot: '',
    });
    if (Array.isArray(offer4Data) && offer4Data[0]?.offer_id) {
      createdOfferIds.push(offer4Data[0].offer_id);
    }

    record(
      '[Anon] submit_offer enforces 3/hr phone rate limit (rejects 4th offer)',
      !offer2Err && !offer3Err && Boolean(offer4Err),
      offer4Err
        ? `Offer 2&3 OK; 4th rejected: ${offer4Err.message}`
        : `offer2Err=${offer2Err?.message}, offer3Err=${offer3Err?.message}, offer4Err=none`
    );
  } finally {
    if (createdOfferIds.length > 0) {
      await serviceClient.from('offers').delete().in('id', createdOfferIds);
    }
    await serviceClient.from('offers').delete().eq('phone', validPhone);
    await serviceClient.from('cars').delete().eq('id', unavailCarId);
  }
}

async function runOwnerApplicationChecks(runId: number, markerTag: string) {
  if (!secretKey) {
    record(
      '[OwnerApps] Setup fixtures',
      false,
      'Missing SUPABASE_SERVICE_ROLE_KEY in .env.local'
    );
    return;
  }

  const serviceClient = createClient<Database>(supabaseUrl!, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  const anonClient = makePublishableClient();

  const validPhone = `95${String(runId).slice(-8)}`;
  const altPhone = `93${String(runId).slice(-8)}`;
  const uploadFolder = randomUUID();
  const otherFolder = randomUUID();
  const validPhotoPath = `${uploadFolder}/rls-check-app-${runId}.png`;
  const createdAppIds: string[] = [];

  try {
    const { error: uploadErr } = await anonClient.storage
      .from('owner-photos')
      .upload(validPhotoPath, new Blob([TINY_PNG_BYTES], { type: 'image/png' }), {
        contentType: 'image/png',
      });

    if (uploadErr) {
      record('[Anon] Upload owner-photos fixture for RPC test', false, uploadErr.message);
      return;
    }

    // 1. Valid application submission via RPC
    const { data: app1Id, error: app1Err } = await anonClient.rpc('submit_owner_application', {
      p_upload_folder: uploadFolder,
      p_owner_name: `${markerTag} Owner 1`,
      p_phone: validPhone,
      p_car_model: 'Hyundai Creta SX',
      p_year: 2022,
      p_expected_price: 2000,
      p_city: 'Nizampet, Hyderabad',
      p_note: 'Clean single-owner car.',
      p_photo_paths: [validPhotoPath],
      p_consent: true,
      p_honeypot: '',
    });

    if (typeof app1Id === 'string' && app1Id) {
      createdAppIds.push(app1Id);
    }

    record(
      '[Anon] submit_owner_application succeeds for valid payload (returns UUID)',
      !app1Err && typeof app1Id === 'string' && /^[0-9a-f-]{36}$/i.test(app1Id),
      app1Err ? app1Err.message : `Created application ${app1Id}`
    );

    // 2. Reject invalid inputs
    const { error: badPhoneErr } = await anonClient.rpc('submit_owner_application', {
      p_upload_folder: uploadFolder,
      p_owner_name: `${markerTag} BadPhone`,
      p_phone: '12345',
      p_car_model: 'Swift',
      p_year: 2022,
      p_expected_price: 1500,
      p_city: 'Miyapur',
      p_note: '',
      p_photo_paths: [],
      p_consent: true,
      p_honeypot: '',
    });
    record(
      '[Anon] submit_owner_application rejects bad phone',
      Boolean(badPhoneErr),
      badPhoneErr ? badPhoneErr.message : 'Unexpectedly accepted bad phone'
    );

    const { error: noConsentErr } = await anonClient.rpc('submit_owner_application', {
      p_upload_folder: uploadFolder,
      p_owner_name: `${markerTag} NoConsent`,
      p_phone: altPhone,
      p_car_model: 'Swift',
      p_year: 2022,
      p_expected_price: 1500,
      p_city: 'Miyapur',
      p_note: '',
      p_photo_paths: [],
      p_consent: false,
      p_honeypot: '',
    });
    record(
      '[Anon] submit_owner_application rejects consent = false',
      Boolean(noConsentErr),
      noConsentErr ? noConsentErr.message : 'Unexpectedly accepted consent=false'
    );

    const { error: honeypotErr } = await anonClient.rpc('submit_owner_application', {
      p_upload_folder: uploadFolder,
      p_owner_name: `${markerTag} Bot`,
      p_phone: altPhone,
      p_car_model: 'Swift',
      p_year: 2022,
      p_expected_price: 1500,
      p_city: 'Miyapur',
      p_note: '',
      p_photo_paths: [],
      p_consent: true,
      p_honeypot: 'http://spam-bot.example',
    });
    record(
      '[Anon] submit_owner_application rejects non-empty honeypot',
      Boolean(honeypotErr),
      honeypotErr ? honeypotErr.message : 'Unexpectedly accepted filled honeypot'
    );

    const { error: badYearErr } = await anonClient.rpc('submit_owner_application', {
      p_upload_folder: uploadFolder,
      p_owner_name: `${markerTag} BadYear`,
      p_phone: altPhone,
      p_car_model: 'Swift',
      p_year: 1999,
      p_expected_price: 1500,
      p_city: 'Miyapur',
      p_note: '',
      p_photo_paths: [],
      p_consent: true,
      p_honeypot: '',
    });
    record(
      '[Anon] submit_owner_application rejects bad year (1999)',
      Boolean(badYearErr),
      badYearErr ? badYearErr.message : 'Unexpectedly accepted year 1999'
    );

    const sixPhotos = [1, 2, 3, 4, 5, 6].map((n) => `${uploadFolder}/photo-${n}.jpg`);
    const { error: tooManyPhotosErr } = await anonClient.rpc('submit_owner_application', {
      p_upload_folder: uploadFolder,
      p_owner_name: `${markerTag} SixPhotos`,
      p_phone: altPhone,
      p_car_model: 'Swift',
      p_year: 2022,
      p_expected_price: 1500,
      p_city: 'Miyapur',
      p_note: '',
      p_photo_paths: sixPhotos,
      p_consent: true,
      p_honeypot: '',
    });
    record(
      '[Anon] submit_owner_application rejects more than 5 photos',
      Boolean(tooManyPhotosErr),
      tooManyPhotosErr ? tooManyPhotosErr.message : 'Unexpectedly accepted 6 photos'
    );

    const { error: wrongFolderErr } = await anonClient.rpc('submit_owner_application', {
      p_upload_folder: uploadFolder,
      p_owner_name: `${markerTag} WrongFolder`,
      p_phone: altPhone,
      p_car_model: 'Swift',
      p_year: 2022,
      p_expected_price: 1500,
      p_city: 'Miyapur',
      p_note: '',
      p_photo_paths: [`${otherFolder}/evil.jpg`],
      p_consent: true,
      p_honeypot: '',
    });
    record(
      '[Anon] submit_owner_application rejects photo path outside UUID folder',
      Boolean(wrongFolderErr),
      wrongFolderErr ? wrongFolderErr.message : 'Unexpectedly accepted path outside UUID folder'
    );

    const { error: badExtErr } = await anonClient.rpc('submit_owner_application', {
      p_upload_folder: uploadFolder,
      p_owner_name: `${markerTag} BadExt`,
      p_phone: altPhone,
      p_car_model: 'Swift',
      p_year: 2022,
      p_expected_price: 1500,
      p_city: 'Miyapur',
      p_note: '',
      p_photo_paths: [`${uploadFolder}/rc-document.pdf`],
      p_consent: true,
      p_honeypot: '',
    });
    record(
      '[Anon] submit_owner_application rejects disallowed extension (.pdf)',
      Boolean(badExtErr),
      badExtErr ? badExtErr.message : 'Unexpectedly accepted .pdf extension'
    );

    // 3. Rate limit check: 2nd from same phone succeeds, 3rd in a day is rejected
    const { data: app2Id, error: app2Err } = await anonClient.rpc('submit_owner_application', {
      p_upload_folder: uploadFolder,
      p_owner_name: `${markerTag} Owner 2`,
      p_phone: validPhone,
      p_car_model: 'Tata Nexon',
      p_year: 2023,
      p_expected_price: 1900,
      p_city: 'Kukatpally',
      p_note: '',
      p_photo_paths: [],
      p_consent: true,
      p_honeypot: '',
    });
    if (typeof app2Id === 'string' && app2Id) createdAppIds.push(app2Id);

    const { data: app3Id, error: app3Err } = await anonClient.rpc('submit_owner_application', {
      p_upload_folder: uploadFolder,
      p_owner_name: `${markerTag} Owner 3`,
      p_phone: validPhone,
      p_car_model: 'Maruti Brezza',
      p_year: 2023,
      p_expected_price: 1900,
      p_city: 'Kukatpally',
      p_note: '',
      p_photo_paths: [],
      p_consent: true,
      p_honeypot: '',
    });
    if (typeof app3Id === 'string' && app3Id) createdAppIds.push(app3Id);

    record(
      '[Anon] submit_owner_application enforces 2/day phone rate limit (rejects 3rd application)',
      !app2Err && Boolean(app3Err),
      app3Err
        ? `2nd OK; 3rd rejected: ${app3Err.message}`
        : `app2Err=${app2Err?.message}, app3Err=none`
    );
  } finally {
    if (createdAppIds.length > 0) {
      await serviceClient.from('owner_applications').delete().in('id', createdAppIds);
    }
    await serviceClient.from('owner_applications').delete().eq('phone', validPhone);
    await serviceClient.storage.from('owner-photos').remove([validPhotoPath]);
  }
}

async function runContactConsentChecks(runId: number, markerTag: string) {
  if (!secretKey) {
    record(
      '[Contacts] Setup fixtures',
      false,
      'Missing SUPABASE_SERVICE_ROLE_KEY in .env.local'
    );
    return;
  }

  const serviceClient = createClient<Database>(supabaseUrl!, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const untypedServiceClient = createClient(supabaseUrl!, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const anonClient = makePublishableClient();

  const noConsentPhone = `92${String(runId).slice(-8)}`;
  const validPhone = `91${String(runId).slice(-7)}1`;
  const altPhone = `91${String(runId).slice(-7)}2`;
  const optOutPhone = `91${String(runId).slice(-7)}3`;

  try {
    // 1. consent = false must create NOTHING in contacts
    const { data: falseData, error: falseErr } = await anonClient.rpc('record_contact', {
      p_name: `${markerTag} No Consent`,
      p_phone: noConsentPhone,
      p_source: 'booking',
      p_consent: false,
      p_honeypot: '',
    });
    const { data: falseRows } = await serviceClient
      .from('contacts')
      .select('id')
      .eq('phone', noConsentPhone);
    record(
      '[Anon] record_contact with consent=false succeeds and creates no row',
      !falseErr && (falseData === null || falseData === undefined) && (falseRows?.length ?? 0) === 0,
      falseErr ? falseErr.message : `rowsCreated=${falseRows?.length ?? 0}`
    );

    // 2. Reject invalid phone, bad source, and filled honeypot
    const { error: badPhoneErr } = await anonClient.rpc('record_contact', {
      p_name: `${markerTag} BadPhone`,
      p_phone: '12345',
      p_source: 'booking',
      p_consent: true,
      p_honeypot: '',
    });
    record(
      '[Anon] record_contact rejects invalid phone',
      Boolean(badPhoneErr),
      badPhoneErr ? badPhoneErr.message : 'Unexpectedly accepted invalid phone'
    );

    const { error: badSourceErr } = await anonClient.rpc('record_contact', {
      p_name: `${markerTag} BadSource`,
      p_phone: altPhone,
      p_source: 'Booking' === 'booking' ? 'invalid' : ('instagram_dm' as 'booking'),
      p_consent: true,
      p_honeypot: '',
    });
    record(
      '[Anon] record_contact rejects disallowed source',
      Boolean(badSourceErr),
      badSourceErr ? badSourceErr.message : 'Unexpectedly accepted disallowed source'
    );

    const { error: hpErr } = await anonClient.rpc('record_contact', {
      p_name: `${markerTag} Bot`,
      p_phone: altPhone,
      p_source: 'optin_page',
      p_consent: true,
      p_honeypot: 'http://spam.example',
    });
    record(
      '[Anon] record_contact rejects filled honeypot',
      Boolean(hpErr),
      hpErr ? hpErr.message : 'Unexpectedly accepted filled honeypot'
    );

    // 3. Valid payload with consent=true inserts contact and returns nothing (void)
    const { data: validResp, error: validErr } = await anonClient.rpc('record_contact', {
      p_name: `${markerTag} Valid`,
      p_phone: validPhone,
      p_source: 'optin_page',
      p_consent: true,
      p_honeypot: '',
    });
    const { data: insertedRow } = await serviceClient
      .from('contacts')
      .select('id, phone, source, consent, opted_out')
      .eq('phone', validPhone)
      .single();

    record(
      '[Anon] record_contact creates consented row and returns nothing',
      !validErr &&
        (validResp === null || validResp === undefined) &&
        Boolean(insertedRow?.id) &&
        insertedRow?.consent === true &&
        insertedRow?.source === 'optin_page' &&
        insertedRow?.opted_out === false,
      validErr ? validErr.message : `phone=${insertedRow?.phone}, resp=${String(validResp)}`
    );

    // 4. Seed an opted_out contact and confirm repeat submission cannot flip opted_out back AND reveals nothing
    await serviceClient.from('contacts').insert({
      name: `${markerTag} OptedOut User`,
      phone: optOutPhone,
      source: 'optin_page',
      consent: true,
      opted_out: true,
      opted_out_at: new Date().toISOString(),
    });

    const { data: repeatResp, error: repeatErr } = await anonClient.rpc('record_contact', {
      p_name: `${markerTag} Attempt Reopt`,
      p_phone: optOutPhone,
      p_source: 'offer',
      p_consent: true,
      p_honeypot: '',
    });
    const { data: afterRepeat } = await serviceClient
      .from('contacts')
      .select('opted_out, source')
      .eq('phone', optOutPhone)
      .single();

    record(
      '[Anon] Repeat record_contact cannot reset opted_out and reveals nothing',
      !repeatErr &&
        (repeatResp === null || repeatResp === undefined) &&
        afterRepeat?.opted_out === true &&
        afterRepeat?.source === 'optin_page',
      repeatErr
        ? repeatErr.message
        : `opted_out=${afterRepeat?.opted_out}, resp=${String(repeatResp)}`
    );

    // 5. Response matches identical null/void for existing vs non-existing numbers + request_contact_optout sets optout_requested
    const { error: unsubErr } = await anonClient.rpc('request_contact_optout', {
      p_phone: validPhone,
      p_honeypot: '',
    });
    const { data: afterUnsub } = await serviceClient
      .from('contacts')
      .select('optout_requested, opted_out')
      .eq('phone', validPhone)
      .single();
    record(
      '[Anon] request_contact_optout sets optout_requested without immediately forcing opted_out',
      !unsubErr && afterUnsub?.optout_requested === true && afterUnsub?.opted_out === false,
      unsubErr ? unsubErr.message : `optout_requested=${afterUnsub?.optout_requested}`
    );

    // 6. Rate limit check on record_contact: 5 per phone per hour allowed, 6th rejected
    // validPhone already had 1 call above; make 4 more (2..5) and verify 6th fails
    let midErr: string | null = null;
    for (let i = 2; i <= 5; i += 1) {
      const { error: stepErr } = await anonClient.rpc('record_contact', {
        p_name: `${markerTag} Rate ${i}`,
        p_phone: validPhone,
        p_source: 'booking',
        p_consent: true,
        p_honeypot: '',
      });
      if (stepErr) midErr = stepErr.message;
    }
    const { error: sixthErr } = await anonClient.rpc('record_contact', {
      p_name: `${markerTag} Rate 6`,
      p_phone: validPhone,
      p_source: 'booking',
      p_consent: true,
      p_honeypot: '',
    });
    record(
      '[Anon] record_contact enforces 5/hr phone rate limit (rejects 6th submission)',
      !midErr && Boolean(sixthErr),
      sixthErr ? `5th OK; 6th rejected: ${sixthErr.message}` : `midErr=${midErr}, sixthErr=none`
    );
  } finally {
    const phones = [noConsentPhone, validPhone, altPhone, optOutPhone];
    await serviceClient.from('contacts').delete().in('phone', phones);
    await untypedServiceClient.from('contact_submission_events').delete().in('phone', phones);
  }
}

async function main() {
  const runId = Date.now();
  const markerPhone = '+910000000000';
  const markerTag = `[RLS_CHECK_${runId}]`;

  const { sampleCarId, sampleCarDailyPrice, ownerPhotoPath, dummyUuid } = await runAnonChecks(
    runId,
    markerPhone,
    markerTag
  );
  const anonClient = makePublishableClient();
  const { data: twoCars } = await anonClient
    .from('cars')
    .select('id')
    .order('sort_order', { ascending: true })
    .limit(2);
  const otherCarId = twoCars?.[1]?.id ?? 'maruti-swift';

  try {
    await runCouponAndDiscountSecrecyChecks(runId, sampleCarId, otherCarId, markerTag);
    await runBargainOfferChecks(runId, sampleCarId, sampleCarDailyPrice, markerTag);
    await runOwnerApplicationChecks(runId, markerTag);
    await runContactConsentChecks(runId, markerTag);
    await runNonAdminUserChecks(runId, sampleCarId, ownerPhotoPath, dummyUuid, markerTag);
    await runAdminUserChecks(runId, sampleCarId, markerTag);
  } finally {
    if (secretKey) {
      const serviceClient = createClient<Database>(supabaseUrl!, secretKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await serviceClient.storage.from('owner-photos').remove([ownerPhotoPath]);
    }
  }

  const failed = results.filter((r) => !r.passed);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} checks PASSED.`);
  console.log(
    `Test records tagged ${markerTag} / ${ownerPhotoPath} — run \`npm run cleanup:rls\` to remove them.`
  );

  if (failed.length > 0) {
    process.exit(1);
  }
}

main();
