import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useEvent, useEventListener } from 'expo';
import { VideoView, useVideoPlayer } from 'expo-video';
import {
  AppState,
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Platform,
} from 'react-native';
import { createCatalogClient } from '../catalog-client/catalog-client.generated.mjs';
import { catalogRouteReducer, initialCatalogRoute, titleIdentityKey } from './catalog-navigation.mjs';
import { createNativeFixtureClient } from './native-fixture-client.mjs';
import { bookmarkIdentity, bookmarkKey, bookmarkRecordKey } from './native-library.mjs';
import { episodeIdentity, playbackErrorMessage, safePlaybackPosition } from './native-playback.mjs';

const defaultOrigin = Platform.OS === 'android' ? 'http://10.0.2.2:3103' : 'http://localhost:3103';
const apiOrigin = process.env.EXPO_PUBLIC_CATALOG_API_ORIGIN || defaultOrigin;
const fixtureOrigin = process.env.EXPO_PUBLIC_FIXTURE_ORIGIN || 'http://localhost:3103';
const pageSize = 20;

function useCatalogClient() {
  return useMemo(() => createCatalogClient(apiOrigin), []);
}

function requestSignal() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  return { signal: controller.signal, dispose: () => clearTimeout(timeout), abort: () => controller.abort() };
}

function ActionButton({ title, onPress, accessibilityLabel, disabled = false, secondary = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.action, secondary && styles.secondaryAction, disabled && styles.disabledAction, pressed && !disabled && styles.pressedAction]}
    >
      <Text style={[styles.actionText, secondary && styles.secondaryActionText]}>{title}</Text>
    </Pressable>
  );
}

function Notice({ children, tone = 'neutral' }) {
  return <Text accessibilityRole="text" style={[styles.notice, tone === 'error' && styles.errorNotice]}>{children}</Text>;
}

function SignInPanel({ heading, email, password, authStatus, setEmail, setPassword, onSignIn }) {
  return <View style={styles.stack}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{heading}</Text>
    <TextInput accessibilityLabel="Email" autoCapitalize="none" autoComplete="email" keyboardType="email-address" onChangeText={setEmail} placeholder="Email" value={email} style={styles.searchInput} />
    <TextInput accessibilityLabel="Password" autoComplete="current-password" onChangeText={setPassword} placeholder="Password" secureTextEntry value={password} style={styles.searchInput} />
    <ActionButton title="Sign in" disabled={!email || !password || authStatus === 'Signing in…'} onPress={onSignIn} />
    {!!authStatus && <Notice tone={authStatus.startsWith('Email or') || authStatus.includes('unavailable') ? 'error' : 'neutral'}>{authStatus}</Notice>}
  </View>;
}

function NativePlayer({ playback, statusMessage, onSave, onAuthenticate, onClose, onRetry }) {
  const initialPosition = useRef(playback.positionSeconds);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const player = useVideoPlayer({ uri: playback.grant.url, contentType: 'hls' }, instance => {
    instance.timeUpdateEventInterval = 15;
  });
  const { status, error } = useEvent(player, 'statusChange', { status: player.status });
  const currentTime = useRef(0);

  useEffect(() => {
    if (status !== 'readyToPlay') return;
    if (initialPosition.current > 0) player.currentTime = initialPosition.current;
    initialPosition.current = 0;
    player.play();
  }, [player, status]);

  const saveCurrentPosition = useCallback(() => {
    const position = safePlaybackPosition(player.currentTime);
    if (position !== null) onSaveRef.current(position);
  }, [player]);

  useEventListener(player, 'timeUpdate', ({ currentTime: position }) => {
    currentTime.current = position;
    const safePosition = safePlaybackPosition(position);
    if (safePosition !== null) onSaveRef.current(safePosition);
  });
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (!isPlaying) saveCurrentPosition();
  });

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') return;
      saveCurrentPosition();
      player.pause();
    });
    return () => {
      subscription.remove();
      const position = safePlaybackPosition(currentTime.current || player.currentTime);
      if (position !== null) onSaveRef.current(position);
      player.pause();
    };
  }, [player, saveCurrentPosition]);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <ActionButton title="‹  Back to episode list" secondary onPress={onClose} />
      <Text accessibilityRole="header" style={styles.title}>{playback.titleName}</Text>
      <Text style={styles.meta}>{playback.episodeName}</Text>
      <VideoView style={styles.video} player={player} nativeControls contentFit="contain" />
      <Text accessibilityLiveRegion="polite" style={styles.muted}>
        {status === 'readyToPlay' ? 'Playback ready' : status === 'error' ? playbackErrorMessage(error) : 'Loading playback…'}
      </Text>
      {!!statusMessage && <View style={styles.stack}>
        <Notice tone="error">{statusMessage}</Notice>
        {statusMessage.includes('session expired') && <ActionButton title="Sign in again" onPress={onAuthenticate} />}
      </View>}
      {status === 'error' && <ActionButton title="Retry playback" onPress={onRetry} />}
    </ScrollView>
  );
}

function CatalogScreen({ client, fixtureClient, route, navigate, goToCatalog }) {
  const [providers, setProviders] = useState([]);
  const [providerStatus, setProviderStatus] = useState('loading');
  const [providerRetry, setProviderRetry] = useState(0);
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('');
  const [retry, setRetry] = useState(0);
  const [titles, setTitles] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [catalogStatus, setCatalogStatus] = useState('loading');
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const requestVersion = useRef(0);
  const cursorRef = useRef(null);
  const [detailRetry, setDetailRetry] = useState(0);
  const detailVersion = useRef(0);
  const [viewer, setViewer] = useState(null);
  const [signInPrompt, setSignInPrompt] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authStatus, setAuthStatus] = useState('');
  const [pendingEpisode, setPendingEpisode] = useState(null);
  const [playback, setPlayback] = useState(null);
  const [playbackStatus, setPlaybackStatus] = useState('');
  const [savedPosition, setSavedPosition] = useState(null);
  const [myListOpen, setMyListOpen] = useState(false);
  const [bookmarks, setBookmarks] = useState([]);
  const [bookmarkStatus, setBookmarkStatus] = useState('idle');
  const [bookmarkError, setBookmarkError] = useState('');
  const [bookmarkBusy, setBookmarkBusy] = useState('');
  const [bookmarkMessage, setBookmarkMessage] = useState('');
  const bookmarkRequest = useRef(0);
  const [progressItems, setProgressItems] = useState([]);
  const [progressStatus, setProgressStatus] = useState('idle');
  const [progressError, setProgressError] = useState('');
  const [resumeTarget, setResumeTarget] = useState(null);
  const progressRequest = useRef(0);
  const savingProgress = useRef(false);
  const queuedProgress = useRef(null);
  const identity = route.screen === 'detail' ? route.identity : null;
  const identityKey = identity ? titleIdentityKey(identity) : '';
  const [detail, setDetail] = useState({ status: 'idle', title: null });

  const loadBookmarks = useCallback(async () => {
    const requestId = ++bookmarkRequest.current;
    if (!viewer) {
      setBookmarks([]);
      setBookmarkStatus('idle');
      setBookmarkError('');
      return;
    }
    setBookmarkStatus('loading');
    setBookmarkError('');
    try {
      const { items } = await fixtureClient.bookmarks();
      if (requestId !== bookmarkRequest.current) return;
      setBookmarks(Array.isArray(items) ? items : []);
      setBookmarkStatus('ready');
    } catch (error) {
      if (requestId !== bookmarkRequest.current) return;
      if (error.status === 401) {
        setViewer(null);
        setAuthStatus('Your fixture session expired. Sign in again to access My List.');
        setBookmarkError('Your session expired. Sign in again to view My List.');
      } else {
        setBookmarkError('Could not load My List. Check your connection and try again.');
      }
      setBookmarkStatus('error');
    }
  }, [fixtureClient, viewer]);

  useEffect(() => {
    loadBookmarks();
  }, [loadBookmarks]);

  const loadProgress = useCallback(async () => {
    const requestId = ++progressRequest.current;
    if (!viewer) {
      setProgressItems([]);
      setProgressStatus('idle');
      setProgressError('');
      return;
    }
    setProgressStatus('loading');
    setProgressError('');
    try {
      const { items } = await fixtureClient.progressList();
      if (requestId !== progressRequest.current) return;
      const recent = (Array.isArray(items) ? items : []).filter(item =>
        item && typeof item.source === 'string' && typeof item.title_id === 'string' &&
        typeof item.locale === 'string' && typeof item.episode_id === 'string' &&
        Number.isFinite(item.position_seconds) && item.position_seconds > 0,
      ).slice(0, 10);
      const rows = await Promise.all(recent.map(async item => {
        const identity = { source: item.source, id: item.title_id, locale: item.locale };
        try {
          const title = await fixtureClient.title(identity);
          const episode = title.episodes?.find(row => row.id === item.episode_id);
          return { ...identity, episodeId: item.episode_id, positionSeconds: item.position_seconds, titleName: title.name, episodeName: episode?.name || `Episode ${item.episode_id}`, unavailable: !episode };
        } catch {
          return { ...identity, episodeId: item.episode_id, positionSeconds: item.position_seconds, titleName: 'Unavailable title', episodeName: `Episode ${item.episode_id}`, unavailable: true };
        }
      }));
      if (requestId !== progressRequest.current) return;
      setProgressItems(rows);
      setProgressStatus('ready');
    } catch (error) {
      if (requestId !== progressRequest.current) return;
      if (error.status === 401) {
        setViewer(null);
        setAuthStatus('Your fixture session expired. Sign in again to access My List.');
      }
      setProgressError(error.status === 401 ? 'Your session expired. Sign in again to view progress.' : 'Could not load recent progress. Try again.');
      setProgressStatus('error');
    }
  }, [fixtureClient, viewer]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  useEffect(() => {
    let active = true;
    const request = requestSignal();
    client.providers(request.signal)
      .then(({ providers: rows }) => {
        if (!active) return;
        setProviders(Array.isArray(rows) ? rows : []);
        setProviderStatus('ready');
      })
      .catch(() => {
        if (active) setProviderStatus('error');
      })
      .finally(request.dispose);
    return () => { active = false; request.abort(); };
  }, [client, providerRetry]);

  const loadTitles = useCallback(async ({ append = false } = {}) => {
    const version = ++requestVersion.current;
    const request = requestSignal();
    if (append) {
      setLoadingMore(true);
      setLoadMoreError(false);
    }
    else {
      setCatalogStatus('loading');
      setLoadMoreError(false);
      cursorRef.current = null;
      setCursor(null);
    }
    try {
      const result = await client.list({
        source: source || undefined,
        q: query || undefined,
        limit: pageSize,
        cursor: append ? cursorRef.current || undefined : undefined,
      }, request.signal);
      if (version !== requestVersion.current) return;
      const rows = Array.isArray(result.titles) ? result.titles : [];
      setTitles(previous => append ? [...previous, ...rows] : rows);
      cursorRef.current = result.nextCursor || null;
      setCursor(cursorRef.current);
      setCatalogStatus('ready');
    } catch (error) {
      if (version !== requestVersion.current) return;
      if (append) {
        setCatalogStatus('ready');
        setLoadMoreError(true);
      }
      else setCatalogStatus('error');
    } finally {
      request.dispose();
      if (version === requestVersion.current) {
        setLoadingMore(false);
        setRefreshing(false);
      }
    }
  }, [client, source, query]);

  useEffect(() => {
    loadTitles();
    return () => { requestVersion.current += 1; };
  }, [loadTitles, retry]);

  useEffect(() => {
    if (!identity) {
      detailVersion.current += 1;
      setDetail({ status: 'idle', title: null });
      return undefined;
    }
    const version = ++detailVersion.current;
    const request = requestSignal();
    setDetail({ status: 'loading', title: null });
    client.title(identity, request.signal)
      .then(title => {
        if (version === detailVersion.current) setDetail({ status: 'ready', title });
      })
      .catch(() => {
        if (version === detailVersion.current) setDetail({ status: 'error', title: null });
      })
      .finally(request.dispose);
    return () => { request.abort(); };
  }, [client, identityKey, detailRetry]);

  useEffect(() => {
    setSignInPrompt(false);
    setPendingEpisode(null);
    setPlaybackStatus('');
    setSavedPosition(null);
  }, [identityKey]);

  const openTitle = title => navigate({ type: 'open-title', title });
  const retryDetail = () => {
    setDetailRetry(value => value + 1);
  };

  const toggleBookmark = useCallback(async title => {
    if (!viewer) {
      setSignInPrompt(true);
      setAuthStatus('Sign in to save titles to My List.');
      return;
    }
    let identity;
    try { identity = bookmarkIdentity(title); }
    catch {
      setBookmarkError('This title cannot be saved because its identity is incomplete.');
      return;
    }
    const key = bookmarkKey(identity);
    const exists = bookmarks.some(item => bookmarkRecordKey(item) === key);
    setBookmarkBusy(key);
    setBookmarkError('');
    setBookmarkMessage('');
    try {
      if (exists) {
        await fixtureClient.removeBookmark(identity);
        setBookmarks(items => items.filter(item => bookmarkRecordKey(item) !== key));
        setBookmarkMessage('Removed from My List.');
      } else {
        await fixtureClient.saveBookmark(identity);
        setBookmarks(items => [{ source: identity.source, title_id: identity.id, locale: identity.locale, name: title.name || 'Saved series' }, ...items]);
        setBookmarkMessage('Saved to My List.');
      }
      setBookmarkStatus('ready');
    } catch (error) {
      if (error.status === 401) {
        setViewer(null);
        setSignInPrompt(true);
        setAuthStatus('Your fixture session expired. Sign in again to save titles.');
      } else {
        setBookmarkError('Could not update My List. Check your connection and try again.');
      }
    } finally {
      setBookmarkBusy('');
    }
  }, [bookmarks, fixtureClient, viewer]);

  const removeBookmark = useCallback(async item => {
    const identity = bookmarkIdentity({ source: item.source, id: item.title_id, locale: item.locale });
    const key = bookmarkKey(identity);
    setBookmarkBusy(key);
    setBookmarkError('');
    try {
      await fixtureClient.removeBookmark(identity);
      setBookmarks(items => items.filter(row => bookmarkRecordKey(row) !== key));
      setBookmarkMessage('Removed from My List.');
    } catch (error) {
      if (error.status === 401) {
        setViewer(null);
        setAuthStatus('Your fixture session expired. Sign in again to edit My List.');
        setBookmarkError('Your session expired. Sign in again to edit My List.');
      } else {
        setBookmarkError('Could not remove this title. Check your connection and try again.');
      }
    } finally {
      setBookmarkBusy('');
    }
  }, [fixtureClient]);

  const savePlaybackProgress = useCallback(async (episode, seconds) => {
    const position = safePlaybackPosition(seconds);
    if (!viewer || position === null) return;
    queuedProgress.current = { episode, position };
    if (savingProgress.current) return;
    savingProgress.current = true;
    try {
      while (queuedProgress.current) {
        const next = queuedProgress.current;
        queuedProgress.current = null;
        const result = await fixtureClient.setProgress(next.episode, next.position);
        setSavedPosition(result.positionSeconds);
      }
    } catch (error) {
      queuedProgress.current = null;
      if (error.status === 401) {
        setViewer(null);
        setPlaybackStatus('Your fixture session expired. Sign in again to save progress.');
      } else {
        setPlaybackStatus('Playback continues, but progress could not be saved.');
      }
    } finally {
      savingProgress.current = false;
    }
  }, [fixtureClient, viewer]);

  const startPlayback = useCallback(async episode => {
    setPlayback(null);
    setPlaybackStatus('Loading playback…');
    try {
      const [progress, grant] = await Promise.all([
        fixtureClient.progress(episode),
        fixtureClient.fixtureGrant(episode, 'playback'),
      ]);
      setPlayback({
        episode,
        grant,
        positionSeconds: safePlaybackPosition(progress.positionSeconds) ?? 0,
        titleName: detail.title.name,
        episodeName: detail.title.episodes.find(row => row.id === episode.episodeId)?.name || 'Episode',
      });
      setPlaybackStatus('');
      setSavedPosition(null);
    } catch (error) {
      if (error.status === 401) {
        setViewer(null);
        setPendingEpisode(episode);
        setSignInPrompt(true);
        setAuthStatus('Sign in to watch this episode.');
        setPlaybackStatus('');
      } else {
        setPlaybackStatus(playbackErrorMessage(error));
      }
    }
  }, [detail.title, fixtureClient]);

  const requestPlayback = episode => {
    let identity;
    try { identity = episodeIdentity(route.identity, episode); }
    catch {
      setPlaybackStatus('Playback is available only for fixture episodes.');
      return;
    }
    setPendingEpisode(identity);
    if (!viewer) {
      setSignInPrompt(true);
      setAuthStatus('Sign in to watch this episode.');
      return;
    }
    startPlayback(identity);
  };

  const signIn = async () => {
    setAuthStatus('Signing in…');
    try {
      await fixtureClient.login(email, password);
      const { user: currentViewer } = await fixtureClient.session();
      setViewer(currentViewer);
      setPassword('');
      setSignInPrompt(false);
      setAuthStatus('');
      if (pendingEpisode) startPlayback(pendingEpisode);
    } catch (error) {
      setAuthStatus(error.status === 401 ? 'Email or password is incorrect.' : 'Fixture sign-in is unavailable. Check the local API connection.');
    }
  };

  const signOut = async () => {
    bookmarkRequest.current += 1;
    progressRequest.current += 1;
    try { await fixtureClient.logout(); }
    finally {
      setViewer(null);
      setPlayback(null);
      setSignInPrompt(false);
      setPendingEpisode(null);
      setBookmarks([]);
      setBookmarkStatus('idle');
      setBookmarkError('');
      setBookmarkMessage('');
      setProgressItems([]);
      setProgressStatus('idle');
      setProgressError('');
    }
  };

  if (myListOpen) {
    return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <ActionButton title="‹  Back to catalog" secondary onPress={() => setMyListOpen(false)} />
      {viewer && <View style={styles.viewerBar}><Text style={styles.meta}>Signed in as {viewer.email}</Text><ActionButton title="Sign out" secondary onPress={signOut} /></View>}
      <Text accessibilityRole="header" style={styles.title}>My List</Text>
      <Text style={styles.muted}>Titles saved to your account.</Text>
      {!viewer && <SignInPanel heading="Sign in to view My List" email={email} password={password} authStatus={authStatus} setEmail={setEmail} setPassword={setPassword} onSignIn={signIn} />}
      {viewer && <View style={styles.sectionHeading}><Text accessibilityRole="header" style={styles.sectionTitle}>Continue watching</Text></View>}
      {viewer && progressStatus === 'loading' && <View style={styles.loading}><ActivityIndicator accessibilityLabel="Loading recent progress" /><Text style={styles.muted}>Loading recent progress…</Text></View>}
      {viewer && progressStatus === 'error' && <View style={styles.stack}><Notice tone="error">{progressError}</Notice><ActionButton title="Retry progress" secondary onPress={loadProgress} /></View>}
      {viewer && progressStatus === 'ready' && progressItems.length === 0 && <Text style={styles.muted}>Episodes you start will appear here.</Text>}
      {viewer && progressStatus === 'ready' && progressItems.map(item => {
        const identity = { source: item.source, id: item.id, locale: item.locale };
        const key = JSON.stringify([item.source, item.id, item.locale, item.episodeId]);
        const position = `${Math.floor(item.positionSeconds / 60)}:${String(item.positionSeconds % 60).padStart(2, '0')}`;
        return <View key={key} style={styles.savedItem}>
          <Text style={styles.providerLabel}>{item.source} · {item.locale}</Text>
          <Text style={styles.cardTitle}>{item.titleName}</Text>
          <Text style={styles.muted}>{item.episodeName} · Resume at {position}</Text>
          <ActionButton title={item.unavailable || item.source !== 'fixture' ? 'Open series' : 'Continue'} secondary onPress={() => { setResumeTarget(item.unavailable || item.source !== 'fixture' ? null : { ...identity, episodeId: item.episodeId }); setMyListOpen(false); openTitle(identity); }} />
        </View>;
      })}
      {viewer && <View style={styles.sectionHeading}><Text accessibilityRole="header" style={styles.sectionTitle}>Saved titles</Text></View>}
      {viewer && bookmarkStatus === 'loading' && <View style={styles.loading}><ActivityIndicator accessibilityLabel="Loading My List" /><Text style={styles.muted}>Loading My List…</Text></View>}
      {viewer && bookmarkStatus === 'error' && <View style={styles.stack}><Notice tone="error">{bookmarkError}</Notice><ActionButton title="Retry My List" onPress={loadBookmarks} /></View>}
      {viewer && bookmarkStatus === 'ready' && bookmarks.length === 0 && <Notice>Your list is empty. Save a series from its details to keep it here.</Notice>}
      {!!bookmarkMessage && <Notice>{bookmarkMessage}</Notice>}
      {viewer && bookmarkStatus === 'ready' && bookmarks.map(item => {
        const key = bookmarkKey({ source: item.source, id: item.title_id, locale: item.locale });
        return <View key={key} style={styles.savedItem}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.name || 'saved series'}, ${item.source}, ${item.locale}`} onPress={() => { setMyListOpen(false); openTitle({ source: item.source, id: item.title_id, locale: item.locale }); }} style={styles.savedItemOpen}>
            <Text style={styles.providerLabel}>{item.source} · {item.locale}</Text>
            <Text style={styles.cardTitle}>{item.name || 'Saved series'}</Text>
          </Pressable>
          <ActionButton title={bookmarkBusy === key ? 'Removing…' : 'Remove'} secondary disabled={bookmarkBusy === key} onPress={() => removeBookmark(item)} />
        </View>;
      })}
    </ScrollView>;
  }

  if (identity) {
    if (playback) return <NativePlayer
      playback={playback}
      statusMessage={playbackStatus}
      onSave={seconds => savePlaybackProgress(playback.episode, seconds)}
      onAuthenticate={() => { setPlayback(null); setPendingEpisode(playback.episode); setSignInPrompt(true); setAuthStatus('Sign in to continue.'); }}
      onClose={() => { setPlayback(null); setPlaybackStatus(''); }}
      onRetry={() => startPlayback(playback.episode)}
    />;
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <ActionButton title="‹  Back to catalog" secondary onPress={goToCatalog} />
        {viewer && <View style={styles.viewerBar}><Text style={styles.meta}>Signed in as {viewer.email}</Text><ActionButton title="Sign out" secondary onPress={signOut} /></View>}
        {detail.status === 'loading' && <View style={styles.loading}><ActivityIndicator accessibilityLabel="Loading title details" /><Text style={styles.muted}>Loading title details…</Text></View>}
        {detail.status === 'error' && <View style={styles.stack}><Notice tone="error">Could not load this title. Check your connection and try again.</Notice><ActionButton title="Retry" onPress={retryDetail} /></View>}
        {detail.status === 'ready' && detail.title && <>
          <Text accessibilityRole="header" style={styles.title}>{detail.title.name}</Text>
          <Text style={styles.meta}>{detail.title.source} · {detail.title.locale}</Text>
          <Text style={styles.synopsis}>{detail.title.synopsis || 'No synopsis is available.'}</Text>
          {resumeTarget && titleIdentityKey(resumeTarget) === identityKey && detail.title.episodes.some(row => row.id === resumeTarget.episodeId) && <ActionButton title={`Resume ${detail.title.episodes.find(row => row.id === resumeTarget.episodeId)?.name || 'episode'}`} onPress={() => {
            const episode = detail.title.episodes.find(row => row.id === resumeTarget.episodeId);
            if (episode) requestPlayback(episode);
            setResumeTarget(null);
          }} />}
          <ActionButton
            title={!viewer ? 'Save to My List' : bookmarkStatus === 'loading' ? 'Checking My List…' : bookmarks.some(item => bookmarkRecordKey(item) === bookmarkKey(detail.title)) ? 'Remove from My List' : 'Save to My List'}
            secondary
            disabled={bookmarkBusy === bookmarkKey(detail.title) || (viewer && bookmarkStatus === 'loading')}
            onPress={() => toggleBookmark(detail.title)}
          />
          {!!bookmarkError && <Notice tone="error">{bookmarkError}</Notice>}
          {!!bookmarkMessage && <Notice>{bookmarkMessage}</Notice>}
          <View style={styles.sectionHeading}><Text accessibilityRole="header" style={styles.sectionTitle}>Episodes</Text><Text style={styles.meta}>{detail.title.episodes.length}</Text></View>
          {signInPrompt && <SignInPanel heading="Sign in to watch or save titles" email={email} password={password} authStatus={authStatus} setEmail={setEmail} setPassword={setPassword} onSignIn={signIn} />}
          {!!playbackStatus && <Notice tone="error">{playbackStatus}</Notice>}
          {savedPosition !== null && <Notice>Progress saved at {savedPosition}s.</Notice>}
          {detail.title.source !== 'fixture' && <Notice>Playback is not available for this source yet.</Notice>}
          {detail.title.episodes.length === 0
            ? <Notice>No episodes are available for this title yet.</Notice>
            : detail.title.episodes.map(episode => (
              <View key={episode.id} style={styles.episode}>
                <Text style={styles.episodeNumber}>EP {episode.number}</Text>
                <Text style={styles.episodeName}>{episode.name}</Text>
                {detail.title.source === 'fixture' && <ActionButton title="Watch" onPress={() => requestPlayback(episode)} />}
              </View>
            ))}
        </>}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadTitles(); }} tintColor={colors.accent} />}
    >
      <View style={styles.header}>
        <Text style={styles.eyebrow}>SERIES VIRAL BOX</Text>
        <Text accessibilityRole="header" style={styles.title}>Browse series</Text>
        <Text style={styles.muted}>Find a story and explore its episodes.</Text>
      </View>
      <ActionButton title={viewer ? `My List · ${bookmarks.length}` : 'My List'} secondary onPress={() => { setBookmarkMessage(''); setMyListOpen(true); }} />
      <View style={styles.searchRow}>
        <TextInput
          accessibilityLabel="Search series"
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setQueryInput}
          onSubmitEditing={() => setQuery(queryInput.trim())}
          placeholder="Search titles"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          value={queryInput}
          style={styles.searchInput}
        />
        <ActionButton title="Search" onPress={() => setQuery(queryInput.trim())} />
      </View>
      <View style={styles.sectionHeading}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Providers</Text>
      </View>
      {providerStatus === 'loading' && <View style={styles.providerLoading}><ActivityIndicator accessibilityLabel="Loading providers" /><Text style={styles.muted}>Loading providers…</Text></View>}
      {providerStatus === 'error' && <View style={styles.stack}><Notice tone="error">Could not load providers. You can still browse all series.</Notice><ActionButton title="Retry providers" secondary onPress={() => setProviderRetry(value => value + 1)} /></View>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {['', ...providers].map(provider => {
          const selected = source === provider;
          return <Pressable key={provider || 'all'} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setSource(provider)} style={[styles.chip, selected && styles.selectedChip]}>
            <Text style={[styles.chipText, selected && styles.selectedChipText]}>{provider || 'All'}</Text>
          </Pressable>;
        })}
      </ScrollView>
      <View style={styles.sectionHeading}><Text accessibilityRole="header" style={styles.sectionTitle}>Series</Text></View>
      {catalogStatus === 'loading' && <View style={styles.loading}><ActivityIndicator accessibilityLabel="Loading catalog" /><Text style={styles.muted}>Loading catalog…</Text></View>}
      {catalogStatus === 'error' && <View style={styles.stack}><Notice tone="error">Could not load the catalog. Check your connection and try again.</Notice><ActionButton title="Retry" onPress={() => setRetry(value => value + 1)} /></View>}
      {catalogStatus === 'ready' && titles.length === 0 && <Notice>No series match these filters.</Notice>}
      {catalogStatus === 'ready' && titles.map(title => (
        <Pressable
          key={titleIdentityKey(title)}
          accessibilityRole="button"
          accessibilityLabel={`Open ${title.name}, ${title.source}, ${title.locale}`}
          onPress={() => openTitle(title)}
          style={({ pressed }) => [styles.card, pressed && styles.pressedCard]}
        >
          <View style={styles.cardTop}><Text style={styles.providerLabel}>{title.source} · {title.locale}</Text><Text style={styles.chevron}>›</Text></View>
          <Text style={styles.cardTitle}>{title.name}</Text>
          <Text numberOfLines={3} style={styles.cardSynopsis}>{title.synopsis || 'Open to view available episodes.'}</Text>
        </Pressable>
      ))}
      {loadMoreError && <Notice tone="error">Could not load more series. Try again.</Notice>}
      {cursor && catalogStatus === 'ready' && <ActionButton title={loadingMore ? 'Loading…' : loadMoreError ? 'Retry loading more' : 'Load more'} disabled={loadingMore} onPress={() => loadTitles({ append: true })} secondary />}
    </ScrollView>
  );
}

export default function App() {
  const client = useCatalogClient();
  const fixtureClient = useMemo(() => createNativeFixtureClient(fixtureOrigin), []);
  const [route, navigate] = useReducer(catalogRouteReducer, initialCatalogRoute);
  const goToCatalog = () => navigate({ type: 'back-to-catalog' });
  return (
    <SafeAreaView style={styles.app}>
      <CatalogScreen client={client} fixtureClient={fixtureClient} route={route} navigate={navigate} goToCatalog={goToCatalog} />
    </SafeAreaView>
  );
}

const colors = {
  background: '#f5f6f8', surface: '#ffffff', text: '#17202b', muted: '#66717f',
  border: '#dce1e7', accent: '#2455a6', accentSoft: '#e8effb', danger: '#9d2e32',
};

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.background },
  page: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 42, gap: 14 },
  header: { gap: 6, paddingTop: 6, paddingBottom: 4 },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: colors.text, fontSize: 28, lineHeight: 34, fontWeight: '800' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  meta: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, minHeight: 48, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface, color: colors.text, fontSize: 16 },
  action: { minHeight: 44, paddingHorizontal: 16, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  secondaryAction: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  disabledAction: { opacity: 0.55 },
  pressedAction: { opacity: 0.76 },
  actionText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  secondaryActionText: { color: colors.text },
  chips: { gap: 8, paddingVertical: 2 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border, borderRadius: 20, backgroundColor: colors.surface, justifyContent: 'center' },
  selectedChip: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  chipText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  selectedChipText: { color: colors.accent },
  card: { padding: 16, gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.surface },
  pressedCard: { backgroundColor: colors.accentSoft },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  providerLabel: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  chevron: { color: colors.muted, fontSize: 24, lineHeight: 24 },
  cardTitle: { color: colors.text, fontSize: 17, lineHeight: 23, fontWeight: '700' },
  cardSynopsis: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  loading: { minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: 10 },
  providerLoading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  notice: { padding: 14, borderRadius: 12, backgroundColor: colors.surface, color: colors.muted, fontSize: 14, lineHeight: 20 },
  errorNotice: { color: colors.danger, borderWidth: 1, borderColor: '#e7b9bc' },
  stack: { gap: 10 },
  synopsis: { color: colors.text, fontSize: 15, lineHeight: 23, paddingVertical: 6 },
  episode: { minHeight: 64, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, justifyContent: 'center', gap: 3 },
  savedItem: { padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 10 },
  savedItemOpen: { minHeight: 52, justifyContent: 'center', gap: 4 },
  viewerBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  video: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000', borderRadius: 12 },
  episodeNumber: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  episodeName: { color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: '600' },
});
