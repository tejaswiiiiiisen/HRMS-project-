'use client';
import React from 'react';
import { Input } from '@/components/ui/Input';
import { PhoneNumberInput } from '@/components/ui/PhoneNumberInput';
import { CountrySelect } from '@/components/ui/CountrySelect';
import { StateSelect } from '@/components/ui/StateSelect';
import { CitySelect } from '@/components/ui/CitySelect';
import { DISTRICT_COUNTRIES } from '@/types/address';
import { getPostalCodePlaceholder } from '@/utils/postalCodeValidation';
import type { AddressFormData } from '@/types/address';
import type { CountryCode } from 'libphonenumber-js';
import { MapPin, Phone } from 'lucide-react';

interface AddressFormErrors {
    addressLine1?: string;
    addressLine2?: string;
    country?: string;
    state?: string;
    city?: string;
    district?: string;
    postalCode?: string;
    landmark?: string;
    phoneNumber?: string;
    alternatePhoneNumber?: string;
}

interface AddressFormProps {
    value: AddressFormData;
    onChange: (data: AddressFormData) => void;
    errors?: AddressFormErrors;
    disabled?: boolean;
    disabledFields?: Set<string>;
    /** If true, hides the contact (phone) section */
    hideContact?: boolean;
    /** If true, hides section headers */
    compact?: boolean;
}

/**
 * Composite address + contact form component.
 * Handles cascading dependencies (Country → State → City).
 * Reusable across Employee, Company, Branch, Client forms.
 */
export function AddressForm({
    value,
    onChange,
    errors = {},
    disabled = false,
    disabledFields,
    hideContact = false,
    compact = false,
}: AddressFormProps) {
    const showDistrict = DISTRICT_COUNTRIES.includes(value.countryCode);

    const updateField = <K extends keyof AddressFormData>(
        field: K,
        fieldValue: AddressFormData[K]
    ) => {
        onChange({ ...value, [field]: fieldValue });
    };

    const handleCountryChange = (country: { name: string; isoCode: string }) => {
        onChange({
            ...value,
            country: country.name,
            countryCode: country.isoCode,
            // Auto-sync phone country code to match address country
            phoneCountryCode: country.isoCode,
            // Clear dependent fields
            state: '',
            stateCode: '',
            city: '',
            district: '',
            postalCode: '',
        });
    };

    const handleStateChange = (state: { name: string; isoCode: string }) => {
        onChange({
            ...value,
            state: state.name,
            stateCode: state.isoCode,
            // Clear dependent city
            city: '',
        });
    };

    const handleCityChange = (city: string) => {
        updateField('city', city);
    };

    return (
        <div className="space-y-6">
            {/* ── Address Information ── */}
            {!compact && (
                <div className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300 transition-colors">
                    <MapPin className="w-4 h-4" />
                    <span>Address Information</span>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Address Line 1 — full width */}
                <div className="md:col-span-2">
                    <Input
                        label={"Address Line 1 *" + (disabledFields?.has('profile.personal.address.addressLine1') ? " (Pending HR Approval)" : "")}
                        value={value.addressLine1}
                        onChange={(e) => updateField('addressLine1', e.target.value)}
                        placeholder="Street address, P.O. box"
                        error={errors.addressLine1}
                        disabled={disabled || disabledFields?.has('profile.personal.address.addressLine1')}
                        id="address-line-1"
                    />
                </div>

                {/* Address Line 2 — full width */}
                <div className="md:col-span-2">
                    <Input
                        label={"Address Line 2" + (disabledFields?.has('profile.personal.address.addressLine2') ? " (Pending HR Approval)" : "")}
                        value={value.addressLine2}
                        onChange={(e) => updateField('addressLine2', e.target.value)}
                        placeholder="Apartment, suite, unit, building (optional)"
                        error={errors.addressLine2}
                        disabled={disabled || disabledFields?.has('profile.personal.address.addressLine2')}
                        id="address-line-2"
                    />
                </div>

                {/* Country */}
                <CountrySelect
                    value={value.countryCode}
                    onChange={handleCountryChange}
                    label={"Country *" + (disabledFields?.has('profile.personal.address.country') ? " (Pending HR Approval)" : "")}
                    error={errors.country}
                    disabled={disabled || disabledFields?.has('profile.personal.address.country')}
                    id="address-country"
                />

                {/* State / Province */}
                <StateSelect
                    countryCode={value.countryCode}
                    value={value.stateCode}
                    onChange={handleStateChange}
                    label={"State / Province *" + (disabledFields?.has('profile.personal.address.state') ? " (Pending HR Approval)" : "")}
                    error={errors.state}
                    disabled={disabled || disabledFields?.has('profile.personal.address.state')}
                    id="address-state"
                />

                {/* City */}
                <CitySelect
                    countryCode={value.countryCode}
                    stateCode={value.stateCode}
                    value={value.city}
                    onChange={handleCityChange}
                    label={"City *" + (disabledFields?.has('profile.personal.address.city') ? " (Pending HR Approval)" : "")}
                    error={errors.city}
                    disabled={disabled || disabledFields?.has('profile.personal.address.city')}
                    id="address-city"
                />

                {/* District — only for South/Southeast Asian countries */}
                {showDistrict && (
                    <Input
                        label={"District" + (disabledFields?.has('profile.personal.address.district') ? " (Pending HR Approval)" : "")}
                        value={value.district}
                        onChange={(e) => updateField('district', e.target.value)}
                        placeholder="District (optional)"
                        error={errors.district}
                        disabled={disabled || disabledFields?.has('profile.personal.address.district')}
                        id="address-district"
                    />
                )}

                {/* Postal / ZIP Code */}
                <Input
                    label={"Postal / ZIP Code *" + (disabledFields?.has('profile.personal.address.postalCode') ? " (Pending HR Approval)" : "")}
                    value={value.postalCode}
                    onChange={(e) => updateField('postalCode', e.target.value)}
                    placeholder={getPostalCodePlaceholder(value.countryCode)}
                    error={errors.postalCode}
                    disabled={disabled || disabledFields?.has('profile.personal.address.postalCode')}
                    id="address-postal-code"
                />

                {/* Landmark */}
                <Input
                    label={"Landmark" + (disabledFields?.has('profile.personal.address.landmark') ? " (Pending HR Approval)" : "")}
                    value={value.landmark}
                    onChange={(e) => updateField('landmark', e.target.value)}
                    placeholder="Near a famous place (optional)"
                    error={errors.landmark}
                    disabled={disabled || disabledFields?.has('profile.personal.address.landmark')}
                    id="address-landmark"
                />
            </div>

            {/* ── Contact Information ── */}
            {!hideContact && (
                <>
                    <div className="border-t border-gray-100 dark:border-gray-800 pt-5 transition-colors">
                        {!compact && (
                            <div className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4 transition-colors">
                                <Phone className="w-4 h-4" />
                                <span>Contact Information</span>
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <PhoneNumberInput
                                key={`phone-${value.phoneCountryCode || value.countryCode || 'IN'}`}
                                value={value.phoneNumber}
                                onChange={(val) => updateField('phoneNumber', val)}
                                defaultCountry={(value.phoneCountryCode || value.countryCode || 'IN') as CountryCode}
                                onCountryChange={(c) => updateField('phoneCountryCode', c)}
                                label={"Phone Number *" + (disabledFields?.has('profile.personal.phone') ? " (Pending HR Approval)" : "")}
                                error={errors.phoneNumber}
                                disabled={disabled || disabledFields?.has('profile.personal.phone')}
                                placeholder="Enter phone number"
                                id="contact-phone"
                            />

                            <PhoneNumberInput
                                key={`alt-phone-${value.phoneCountryCode || value.countryCode || 'IN'}`}
                                value={value.alternatePhoneNumber}
                                onChange={(val) => updateField('alternatePhoneNumber', val)}
                                defaultCountry={(value.phoneCountryCode || value.countryCode || 'IN') as CountryCode}
                                label={"Alternate Phone Number" + (disabledFields?.has('profile.personal.alternatePhone') ? " (Pending HR Approval)" : "")}
                                error={errors.alternatePhoneNumber}
                                disabled={disabled || disabledFields?.has('profile.personal.alternatePhone')}
                                placeholder="Alternate number (optional)"
                                id="contact-alt-phone"
                            />
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}

AddressForm.displayName = 'AddressForm';
