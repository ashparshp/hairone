import React, { useEffect, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Images, X } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { RemoteImage } from '../../components/RemoteImage';
import { PageFooter } from '../../components/shop/FormPage';
import { imagePart } from '../../components/shop/useShopForm';
import { Button, Empty, Failed, Header, ListSkeleton, Screen } from '../../components/ui/Kit';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/adminDisplay';
import { getTargetShopId } from '../../utils/shop';

export default function ManageGalleryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();

  const targetShopId = getTargetShopId(user, params.shopId as string | string[] | undefined);

  const [gallery, setGallery] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    fetchGallery();
  }, [targetShopId]);

  const fetchGallery = async () => {
    if (!targetShopId) {
      setLoading(false);
      return;
    }
    setFailed(false);
    try {
      const res = await api.get(`/shops/${targetShopId}`);
      setGallery(res.data.shop.gallery || []);
    } catch (e) {
      console.log(e);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const addPhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.6,
      });
      if (!result.canceled && result.assets[0].uri) uploadPhoto(result.assets[0].uri);
    } catch (e) {
      console.log(e);
      showToast('Failed to pick image', 'error');
    }
  };

  const uploadPhoto = async (uri: string) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('image', imagePart(uri, 'gallery-image.jpg') as any);
      const res = await api.post(`/shops/${targetShopId}/gallery`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setGallery(res.data.gallery || []);
      showToast('Photo added', 'success');
    } catch (e) {
      console.log('Upload Error:', e);
      showToast(getErrorMessage(e, 'Failed to upload image'), 'error');
    } finally {
      setUploading(false);
    }
  };

  const deletePhoto = async (imageUrl: string) => {
    try {
      const res = await api.delete(`/shops/${targetShopId}/gallery`, { data: { imageUrl } });
      setGallery(res.data.gallery || []);
      showToast('Photo deleted', 'success');
    } catch (e) {
      console.log('Delete Error:', e);
      showToast(getErrorMessage(e, 'Failed to delete image'), 'error');
    } finally {
      // The message is shown behind the open photo.
      setSelected(null);
    }
  };

  return (
    <Screen>
      <Header title="Photo gallery" onBack={() => router.back()} />
      {loading ? (
        <ListSkeleton />
      ) : failed ? (
        <Failed
          title="The gallery did not load"
          onRetry={() => { setLoading(true); fetchGallery(); }}
        />
      ) : (
        <>
          <FlatList
            style={styles.fill}
            data={gallery}
            keyExtractor={(item, index) => `${index}-${item}`}
            numColumns={2}
            columnWrapperStyle={styles.pair}
            contentContainerStyle={styles.grid}
            showsVerticalScrollIndicator={false}
            renderItem={({ item, index }) => (
              <TouchableOpacity
                style={[styles.photo, { backgroundColor: colors.surfaceStrong, borderColor: colors.border }]}
                onPress={() => setSelected(item)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={`Open photo ${index + 1} of ${gallery.length}`}
              >
                <RemoteImage
                  uri={item}
                  style={[styles.image, { backgroundColor: colors.surfaceStrong }]}
                  resizeMode="cover"
                />
              </TouchableOpacity>
            )}
            ListEmptyComponent={
              <Empty
                icon={Images}
                title="No photos yet"
                text="Show your shop and your best haircuts. Customers see the photos on your shop page."
              />
            }
          />
          <PageFooter>
            <Button label="Add photo" onPress={addPhoto} busy={uploading} />
          </PageFooter>
        </>
      )}
      <Modal
        visible={!!selected}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}
        statusBarTranslucent
      >
        {selected ? (
          <PhotoViewer
            uri={selected}
            onClose={() => setSelected(null)}
            onDelete={() => deletePhoto(selected)}
          />
        ) : null}
      </Modal>
    </Screen>
  );
}

/** One photo on black, with a question before it is deleted. */
function PhotoViewer({
  uri,
  onClose,
  onDelete,
}: {
  uri: string;
  onClose: () => void;
  onDelete: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <View style={[styles.viewer, { backgroundColor: colors.shadow }]}>
      <View style={[styles.viewerTop, { paddingTop: insets.top + 6 }]}>
        <TouchableOpacity
          style={styles.close}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <X size={26} color={colors.white} />
        </TouchableOpacity>
      </View>
      <RemoteImage uri={uri} style={styles.fullImage} resizeMode="contain" />
      <View style={[styles.viewerBottom, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        {asking ? (
          <>
            <Text style={[styles.question, { color: colors.white }]}>Delete this photo?</Text>
            <View style={styles.answers}>
              <Button
                label="Keep"
                kind="plain"
                onPress={() => setAsking(false)}
                disabled={deleting}
                style={styles.fill}
              />
              <Button
                label="Delete"
                kind="dangerPlain"
                onPress={() => { setDeleting(true); onDelete(); }}
                busy={deleting}
                style={styles.fill}
              />
            </View>
          </>
        ) : (
          <TouchableOpacity
            style={styles.delete}
            onPress={() => setAsking(true)}
            accessibilityRole="button"
          >
            <Text style={[styles.deleteText, { color: colors.white }]}>Delete photo</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grid: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 12 },
  pair: { gap: 12 },
  // The last photo of an odd number stays as wide as the others.
  photo: {
    flex: 1,
    maxWidth: '48.3%',
    aspectRatio: 1,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },

  viewer: { flex: 1 },
  viewerTop: { alignItems: 'flex-end', paddingHorizontal: 10 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  fullImage: { flex: 1, backgroundColor: 'transparent' },
  viewerBottom: { paddingHorizontal: 20, paddingTop: 12 },
  question: { fontSize: 16, fontWeight: '600', textAlign: 'center', marginBottom: 14 },
  answers: { flexDirection: 'row', gap: 10 },
  delete: { minHeight: 50, alignItems: 'center', justifyContent: 'center' },
  deleteText: { fontSize: 16, fontWeight: '600' },
});
