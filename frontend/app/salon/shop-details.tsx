import React, { useEffect, useRef, useState } from 'react';
import type { ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Images } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { FormPage } from '../../components/shop/FormPage';
import { BookingRules, ShopProfile } from '../../components/shop/ShopFields';
import { shopFormData, shopToForm, useShopForm } from '../../components/shop/useShopForm';
import { Button, Failed, Group, ListSkeleton, Row, Section } from '../../components/ui/Kit';
import api from '../../services/api';
import { getErrorMessage, plural } from '../../utils/adminDisplay';
import { readBookingRules } from '../../utils/input';
import { getMyShopId } from '../../utils/shop';

export default function ShopDetailsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [shop, setShop] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [tried, setTried] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const shopForm = useShopForm();
  const { form, dirty } = shopForm;

  useEffect(() => {
    fetchShop();
  }, []);

  const fetchShop = async () => {
    const shopId = getMyShopId(user);
    if (!shopId) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get(`/shops/${shopId}`);
      setShop(res.data.shop);
      shopForm.load(shopToForm(res.data.shop));
    } catch (e) {
      console.log(e);
    } finally {
      setLoading(false);
    }
  };

  // Only after a render, when nothing is unsaved any more.
  useEffect(() => {
    if (saved) router.back();
  }, [saved, router]);

  const errors = {
    name: form.name.trim() ? undefined : 'Shop name cannot be empty',
    address: form.address.trim() ? undefined : 'Address cannot be empty',
  };

  const save = async () => {
    setTried(true);
    if (errors.name || errors.address) {
      scroll.current?.scrollTo({ y: 0 });
      return;
    }

    const rules = readBookingRules(form.bufferTime, form.minNotice, form.maxNotice);
    if (!rules) return showToast('Enter the booking rules as whole numbers', 'error');

    setSaving(true);
    try {
      const formData = shopFormData(form, rules, shop.image);
      formData.append('name', form.name);
      formData.append('blockCustomBookings', String(form.onlyEarliest));
      await api.put(`/shops/${shop._id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      showToast('Shop details updated', 'success');
      setSaved(true);
    } catch (e) {
      console.log('Save Shop Error:', e);
      showToast(getErrorMessage(e, 'Failed to save shop details.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!shop) {
    return (
      <FormPage title="Shop details" onBack={() => router.back()}>
        {loading ? (
          <ListSkeleton />
        ) : (
          <Failed
            title="Your shop details did not load"
            onRetry={() => { setLoading(true); fetchShop(); }}
          />
        )}
      </FormPage>
    );
  }

  const photos = shop.gallery?.length;

  return (
    <FormPage
      title="Shop details"
      onBack={() => router.back()}
      dirty={dirty && !saved}
      scroll={scroll}
      footer={<Button label="Save changes" onPress={save} busy={saving} />}
    >
      <ShopProfile
        shopForm={shopForm}
        savedCoords={shop.coordinates}
        errors={tried ? errors : undefined}
      >
        <Group>
          <Row
            icon={Images}
            title="Photo gallery"
            subtitle={photos ? plural(photos, 'photo') : 'No photos yet'}
            onPress={() => router.push('/salon/manage-gallery' as any)}
          />
        </Group>
      </ShopProfile>
      <Section title="Booking rules" />
      <BookingRules shopForm={shopForm} withOnlyEarliest />
    </FormPage>
  );
}
