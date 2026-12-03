import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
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

const defaultOrigin = Platform.OS === 'android' ? 'http://10.0.2.2:3103' : 'http://localhost:3103';
const apiOrigin = process.env.EXPO_PUBLIC_CATALOG_API_ORIGIN || defaultOrigin;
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

function CatalogScreen({ client, route, navigate, goToCatalog }) {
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
  const identity = route.screen === 'detail' ? route.identity : null;
  const identityKey = identity ? titleIdentityKey(identity) : '';
  const [detail, setDetail] = useState({ status: 'idle', title: null });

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

  const openTitle = title => navigate({ type: 'open-title', title });
  const retryDetail = () => {
    setDetailRetry(value => value + 1);
  };

  if (identity) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <ActionButton title="‹  Back to catalog" secondary onPress={goToCatalog} />
        {detail.status === 'loading' && <View style={styles.loading}><ActivityIndicator accessibilityLabel="Loading title details" /><Text style={styles.muted}>Loading title details…</Text></View>}
        {detail.status === 'error' && <View style={styles.stack}><Notice tone="error">Could not load this title. Check your connection and try again.</Notice><ActionButton title="Retry" onPress={retryDetail} /></View>}
        {detail.status === 'ready' && detail.title && <>
          <Text accessibilityRole="header" style={styles.title}>{detail.title.name}</Text>
          <Text style={styles.meta}>{detail.title.source} · {detail.title.locale}</Text>
          <Text style={styles.synopsis}>{detail.title.synopsis || 'No synopsis is available.'}</Text>
          <View style={styles.sectionHeading}><Text accessibilityRole="header" style={styles.sectionTitle}>Episodes</Text><Text style={styles.meta}>{detail.title.episodes.length}</Text></View>
          {detail.title.episodes.length === 0
            ? <Notice>No episodes are available for this title yet.</Notice>
            : detail.title.episodes.map(episode => (
              <View key={episode.id} style={styles.episode}>
                <Text style={styles.episodeNumber}>EP {episode.number}</Text>
                <Text style={styles.episodeName}>{episode.name}</Text>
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
  const [route, navigate] = useReducer(catalogRouteReducer, initialCatalogRoute);
  const goToCatalog = () => navigate({ type: 'back-to-catalog' });
  return (
    <SafeAreaView style={styles.app}>
      <CatalogScreen client={client} route={route} navigate={navigate} goToCatalog={goToCatalog} />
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
  episodeNumber: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  episodeName: { color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: '600' },
});
