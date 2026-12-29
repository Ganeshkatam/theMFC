package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Badge
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.Email
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Phone
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material.icons.rounded.SupportAgent
import androidx.compose.material.icons.rounded.TwoWheeler
import androidx.compose.material.icons.rounded.Verified
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.BuildConfig
import `in`.grkone.mfc.rider.data.displayGender
import `in`.grkone.mfc.rider.data.initials
import `in`.grkone.mfc.rider.ui.OrderFilter
import `in`.grkone.mfc.rider.ui.RiderUiState
import `in`.grkone.mfc.rider.ui.SecondaryScreen
import `in`.grkone.mfc.rider.ui.components.MfcChefHatIcon
import `in`.grkone.mfc.rider.ui.components.RiderAvatarImage
import `in`.grkone.mfc.rider.ui.components.StorefrontLineArt
import `in`.grkone.mfc.rider.ui.components.mfcEntrance
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors
import `in`.grkone.mfc.rider.ui.theme.MfcRiderThemeMode

@Composable
fun ProfileScreen(
    state: RiderUiState,
    notificationsEnabled: Boolean,
    locationEnabled: Boolean = false,
    onBack: () -> Unit,
    onToggleAvailability: () -> Unit,
    onSelectTheme: (MfcRiderThemeMode) -> Unit,
    onOpenOrders: (OrderFilter) -> Unit,
    onOpenSecondary: (SecondaryScreen) -> Unit = {},
    onOpenNotificationSettings: () -> Unit,
    onRequestLocationPermission: () -> Unit = {},
    onPickAvatar: () -> Unit = {},
    onRemoveAvatar: () -> Unit = {},
    onCallSupport: () -> Unit,
    onLogout: () -> Unit,
) {
    val rider = state.rider ?: return
    val isAccountActive = rider.status.equals("active", ignoreCase = true)
    val formattedStatus = rider.status.replaceFirstChar { it.uppercase() }.ifBlank { "Active" }
    val formattedBranches = if (state.activeBranches.isEmpty()) {
        "Not assigned"
    } else {
        state.activeBranches.joinToString(", ") { slug ->
            when (slug.lowercase()) {
                "thagarapuvalasa" -> "Thagarapuvalasa"
                "sangivalasa" -> "Sangivalasa"
                else -> slug.replaceFirstChar { it.uppercase() }
            }
        }
    }

    val onlineBg by animateColorAsState(
        targetValue = if (rider.available) MfcColors.OnlineGreen else MfcColors.OfflineGray,
        animationSpec = tween(240),
        label = "profile_online_bg",
    )

    Column(modifier = Modifier.fillMaxSize()) {
        // Centered Top Header matching mockup
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 10.dp),
        ) {
            IconButton(
                onClick = onBack,
                modifier = Modifier
                    .align(Alignment.CenterStart)
                    .mfcPressScale(0.88f),
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = "Back",
                    tint = MfcColors.Espresso,
                )
            }
            Text(
                text = "Rider Profile",
                fontWeight = FontWeight.Bold,
                fontSize = 19.sp,
                color = MfcColors.Espresso,
                modifier = Modifier.align(Alignment.Center),
            )
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(bottom = 18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Branded Header Wave + Hero Identity Card (adapted with real rider fields only)
            Box(modifier = Modifier.fillMaxWidth()) {
                // Soft curved background accent & faint storefront silhouette
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(148.dp)
                ) {
                    val waveColor = MfcColors.SaffronLight.copy(alpha = if (MfcColors.isDark) 0.16f else 0.22f)
                    val waveDeep = MfcColors.Saffron.copy(alpha = if (MfcColors.isDark) 0.10f else 0.12f)
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val w = size.width
                        val h = size.height
                        val arc = Path().apply {
                            moveTo(0f, h * 0.42f)
                            quadraticTo(w * 0.45f, h * 0.12f, w, h * 0.34f)
                            lineTo(w, h)
                            lineTo(0f, h)
                            close()
                        }
                        drawPath(arc, color = waveColor)
                        val lower = Path().apply {
                            moveTo(0f, h * 0.58f)
                            quadraticTo(w * 0.52f, h * 0.26f, w, h * 0.48f)
                            lineTo(w, h)
                            lineTo(0f, h)
                            close()
                        }
                        drawPath(lower, color = waveDeep)
                    }

                    // Faint MFC wordmark center
                    Column(
                        modifier = Modifier
                            .align(Alignment.TopCenter)
                            .padding(top = 4.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        MfcChefHatIcon(tint = MfcColors.Saffron, width = 34.dp, height = 13.dp)
                        Text(
                            text = "MFC",
                            fontFamily = FontFamily.Serif,
                            fontWeight = FontWeight.Bold,
                            fontSize = 22.sp,
                            color = MfcColors.Saffron,
                            lineHeight = 22.sp,
                        )
                        Text(
                            text = "Manikanta Food Court",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = MfcColors.SaffronDeep,
                        )
                    }

                    StorefrontLineArt(
                        tint = MfcColors.Saffron,
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .padding(top = 6.dp)
                            .width(180.dp)
                            .height(66.dp),
                    )
                }

                // Hero Identity Card overlapping the wave
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 16.dp, end = 16.dp, top = 66.dp)
                        .mfcEntrance(offsetYDp = 12f),
                    shape = RoundedCornerShape(22.dp),
                    color = Color.Transparent,
                    border = BorderStroke(1.dp, MfcColors.BorderWarm),
                    shadowElevation = 2.dp,
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(
                                Brush.horizontalGradient(
                                    colors = listOf(MfcColors.Card, MfcColors.CreamSoft)
                                )
                            )
                            .padding(horizontal = 16.dp, vertical = 18.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        // Circular avatar with camera badge + overlapping Online/Offline pill
                        Box(
                            modifier = Modifier.size(width = 86.dp, height = 92.dp),
                            contentAlignment = Alignment.TopCenter,
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(76.dp)
                                    .clip(CircleShape)
                                    .border(2.5.dp, MfcColors.Card, CircleShape)
                                    .border(1.5.dp, MfcColors.Saffron.copy(alpha = 0.45f), CircleShape)
                                    .clickable(enabled = !state.isUploadingAvatar && state.isOnline) { onPickAvatar() },
                                contentAlignment = Alignment.Center,
                            ) {
                                RiderAvatarImage(
                                    avatarUrl = rider.avatarUrl,
                                    initials = rider.initials(),
                                    initialsSize = 27.sp,
                                    modifier = Modifier.fillMaxSize(),
                                )
                                if (state.isUploadingAvatar) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxSize()
                                            .background(Color.Black.copy(alpha = 0.45f)),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        CircularProgressIndicator(
                                            modifier = Modifier.size(22.dp),
                                            color = Color.White,
                                            strokeWidth = 2.dp,
                                        )
                                    }
                                }
                            }

                            Box(
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .padding(top = 2.dp, end = 2.dp)
                                    .size(24.dp)
                                    .clip(CircleShape)
                                    .background(MfcColors.Saffron)
                                    .border(1.5.dp, MfcColors.Card, CircleShape)
                                    .clickable(enabled = !state.isUploadingAvatar && state.isOnline) { onPickAvatar() },
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.CameraAlt,
                                    contentDescription = "Change profile photo",
                                    tint = Color.White,
                                    modifier = Modifier.size(13.dp),
                                )
                            }

                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(3.dp),
                                modifier = Modifier
                                    .align(Alignment.BottomCenter)
                                    .clip(RoundedCornerShape(999.dp))
                                    .background(onlineBg)
                                    .border(1.5.dp, MfcColors.Card, RoundedCornerShape(999.dp))
                                    .clickable(enabled = !state.isActionBusy && state.isOnline) { onToggleAvailability() }
                                    .padding(horizontal = 10.dp, vertical = 3.dp),
                            ) {
                                if (rider.available) {
                                    Icon(
                                        imageVector = Icons.Rounded.Check,
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(12.dp),
                                    )
                                }
                                Text(
                                    text = if (rider.available) "Online" else "Offline",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White,
                                )
                            }
                        }

                        // Real rider identity metadata
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Text(
                                text = rider.name,
                                fontSize = 19.sp,
                                fontWeight = FontWeight.Bold,
                                color = MfcColors.Espresso,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )

                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(999.dp))
                                    .background(MfcColors.Saffron)
                                    .padding(horizontal = 10.dp, vertical = 3.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.TwoWheeler,
                                    contentDescription = null,
                                    tint = Color.White,
                                    modifier = Modifier.size(13.dp),
                                )
                                Text(
                                    text = "MFC Rider",
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White,
                                )
                            }

                            if (rider.displayId.isNotBlank()) {
                                Text(
                                    text = "ID: ${rider.displayId}",
                                    fontSize = 12.sp,
                                    color = MfcColors.Muted,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }

                            if (rider.phone.isNotBlank()) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Phone,
                                        contentDescription = null,
                                        tint = MfcColors.SaffronDeep,
                                        modifier = Modifier.size(13.dp),
                                    )
                                    Text(
                                        text = rider.phone,
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.Medium,
                                        color = MfcColors.Ink,
                                    )
                                }
                            }

                            if (!rider.avatarUrl.isNullOrBlank()) {
                                Text(
                                    text = "Remove photo",
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MfcColors.SaffronDeep,
                                    modifier = Modifier
                                        .clickable(enabled = !state.isUploadingAvatar && state.isOnline) { onRemoveAvatar() }
                                        .padding(top = 2.dp),
                                )
                            }
                        }
                    }
                }
            }

            // Personal Details Card (real backend fields only: Full Name, Email, Phone, Rider ID)
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .mfcEntrance(delayMs = 50, offsetYDp = 14f),
                color = MfcColors.Card,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                shadowElevation = 2.dp,
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    SectionCardHeader(
                        icon = Icons.Rounded.Person,
                        title = "Personal Details",
                    )
                    KeyValueDetailRow(
                        icon = Icons.Rounded.Person,
                        label = "Full Name",
                        value = rider.name,
                    )
                    if (rider.email.isNotBlank()) {
                        HorizontalDivider(color = MfcColors.DividerWarm)
                        KeyValueDetailRow(
                            icon = Icons.Rounded.Email,
                            label = "Email",
                            value = rider.email,
                        )
                    }
                    if (rider.phone.isNotBlank()) {
                        HorizontalDivider(color = MfcColors.DividerWarm)
                        KeyValueDetailRow(
                            icon = Icons.Rounded.Phone,
                            label = "Phone",
                            value = rider.phone,
                        )
                    }
                    val genderLabel = rider.displayGender()
                    if (!genderLabel.isNullOrBlank()) {
                        HorizontalDivider(color = MfcColors.DividerWarm)
                        KeyValueDetailRow(
                            icon = Icons.Rounded.Person,
                            label = "Gender",
                            value = genderLabel,
                        )
                    }
                    if (rider.displayId.isNotBlank()) {
                        HorizontalDivider(color = MfcColors.DividerWarm)
                        KeyValueDetailRow(
                            icon = Icons.Rounded.Badge,
                            label = "Rider ID",
                            value = rider.displayId,
                        )
                    }
                }
            }

            // Assigned Branch Card
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .mfcEntrance(delayMs = 90, offsetYDp = 14f),
                color = MfcColors.Card,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                shadowElevation = 2.dp,
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(38.dp)
                            .clip(CircleShape)
                            .background(MfcColors.SaffronTint),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.LocationOn,
                            contentDescription = null,
                            tint = MfcColors.Saffron,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        Text(
                            text = "Assigned Branch",
                            fontSize = 12.5.sp,
                            color = MfcColors.Muted,
                        )
                        Text(
                            text = formattedBranches,
                            fontSize = 15.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = MfcColors.Espresso,
                        )
                    }
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(MfcColors.CreamSoft),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Storefront,
                            contentDescription = null,
                            tint = MfcColors.Saffron,
                            modifier = Modifier.size(24.dp),
                        )
                    }
                }
            }

            // MFC Account Card (real status & permission readiness)
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .mfcEntrance(delayMs = 120, offsetYDp = 14f),
                color = MfcColors.Card,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                shadowElevation = 2.dp,
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    SectionCardHeader(
                        icon = Icons.Rounded.Shield,
                        title = "MFC Account",
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            AccountStatusLine(
                                label = "Account $formattedStatus",
                                active = isAccountActive,
                            )
                            HorizontalDivider(color = MfcColors.DividerWarm)
                            AccountStatusLine(
                                label = if (notificationsEnabled) "Alerts Enabled" else "Alerts Disabled",
                                active = notificationsEnabled,
                            )
                            HorizontalDivider(color = MfcColors.DividerWarm)
                            AccountStatusLine(
                                label = if (locationEnabled) "Location Enabled" else "Location Needed",
                                active = locationEnabled,
                            )
                        }

                        Column(
                            modifier = Modifier
                                .clip(RoundedCornerShape(14.dp))
                                .background(if (isAccountActive) MfcColors.OnlineGreenBg else MfcColors.CreamSoft)
                                .padding(horizontal = 14.dp, vertical = 14.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Verified,
                                contentDescription = null,
                                tint = if (isAccountActive) MfcColors.OnlineGreen else MfcColors.Saffron,
                                modifier = Modifier.size(28.dp),
                            )
                            Text(
                                text = if (isAccountActive) "Active Rider" else formattedStatus,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (isAccountActive) MfcColors.OnlineGreen else MfcColors.SaffronDeep,
                            )
                        }
                    }
                }
            }

            // Preserved 3-Theme Appearance Picker (Light / Dark / Midnight)
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .mfcEntrance(delayMs = 150, offsetYDp = 14f),
                color = MfcColors.Card,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                shadowElevation = 2.dp,
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    SectionCardHeader(
                        icon = Icons.Rounded.Palette,
                        title = "App Theme",
                        subtitle = "Choose your preferred riding display",
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        MfcRiderThemeMode.entries.forEach { mode ->
                            val selected = state.themeMode == mode
                            val borderColor by animateColorAsState(
                                targetValue = if (selected) MfcColors.Saffron else MfcColors.BorderWarm,
                                animationSpec = tween(220),
                                label = "theme_border_${mode.id}",
                            )
                            Surface(
                                modifier = Modifier
                                    .weight(1f)
                                    .mfcPressScale(0.96f)
                                    .clickable { onSelectTheme(mode) },
                                shape = RoundedCornerShape(14.dp),
                                color = if (selected) MfcColors.SaffronTint else MfcColors.Cream,
                                border = BorderStroke(if (selected) 2.dp else 1.dp, borderColor),
                            ) {
                                Column(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 12.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(34.dp)
                                            .clip(RoundedCornerShape(9.dp))
                                            .background(mode.previewBg)
                                            .border(
                                                1.dp,
                                                Color.Black.copy(alpha = 0.08f),
                                                RoundedCornerShape(9.dp),
                                            ),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Row(
                                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(width = 18.dp, height = 14.dp)
                                                    .clip(RoundedCornerShape(4.dp))
                                                    .background(mode.previewCard)
                                            )
                                            Box(
                                                modifier = Modifier
                                                    .size(10.dp)
                                                    .clip(CircleShape)
                                                    .background(mode.previewAccent)
                                            )
                                        }
                                        androidx.compose.animation.AnimatedVisibility(
                                            visible = selected,
                                            modifier = Modifier
                                                .align(Alignment.TopEnd)
                                                .padding(3.dp),
                                            enter = scaleIn(
                                                spring(
                                                    dampingRatio = Spring.DampingRatioMediumBouncy,
                                                    stiffness = Spring.StiffnessMedium,
                                                )
                                            ) + fadeIn(tween(140)),
                                            exit = scaleOut(tween(120)) + fadeOut(tween(100)),
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(15.dp)
                                                    .clip(CircleShape)
                                                    .background(MfcColors.Saffron),
                                                contentAlignment = Alignment.Center,
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Rounded.Check,
                                                    contentDescription = "Selected",
                                                    tint = Color.White,
                                                    modifier = Modifier.size(10.dp),
                                                )
                                            }
                                        }
                                    }
                                    Text(
                                        text = mode.label,
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = MfcColors.Espresso,
                                    )
                                    Text(
                                        text = mode.subtitle,
                                        fontSize = 10.5.sp,
                                        color = MfcColors.Muted,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Preserved Actions & Controls Card
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .mfcEntrance(delayMs = 180, offsetYDp = 14f),
                color = MfcColors.Card,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                shadowElevation = 2.dp,
            ) {
                Column {
                    ProfileActionRow(
                        icon = Icons.Rounded.History,
                        title = "Order History",
                        onClick = { onOpenOrders(OrderFilter.COMPLETED) },
                    )
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    ProfileActionRow(
                        icon = Icons.Rounded.AccountBalanceWallet,
                        title = "Payment Collection",
                        onClick = { onOpenSecondary(SecondaryScreen.PAYMENT_COLLECTION) },
                    )
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    ProfileActionRow(
                        icon = Icons.Rounded.Payments,
                        title = "Cash Handover",
                        onClick = { onOpenSecondary(SecondaryScreen.CASH_HANDOVER) },
                    )
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    ProfileActionRow(
                        icon = Icons.Rounded.Notifications,
                        title = if (state.unreadNotificationCount > 0) {
                            "Notifications (${state.unreadNotificationCount})"
                        } else {
                            "Notifications"
                        },
                        onClick = { onOpenSecondary(SecondaryScreen.NOTIFICATIONS) },
                    )
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    ProfileActionRow(
                        icon = Icons.Rounded.SupportAgent,
                        title = "Help & Support",
                        onClick = { onOpenSecondary(SecondaryScreen.HELP_SUPPORT) },
                    )
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    ProfileActionRow(
                        icon = Icons.Rounded.Settings,
                        title = "Settings & Preferences",
                        onClick = { onOpenSecondary(SecondaryScreen.SETTINGS) },
                    )
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Rounded.Verified, contentDescription = null, tint = MfcColors.Espresso)
                        Spacer(Modifier.width(14.dp))
                        Text(
                            text = "Availability",
                            fontSize = 14.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = MfcColors.Espresso,
                            modifier = Modifier.weight(1f),
                        )
                        Switch(
                            checked = rider.available,
                            onCheckedChange = { onToggleAvailability() },
                            enabled = !state.isActionBusy && state.isOnline,
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = Color.White,
                                checkedTrackColor = MfcColors.OnlineGreen,
                            ),
                        )
                    }
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    ProfileActionRow(
                        icon = Icons.Rounded.LocationOn,
                        title = if (locationEnabled) "Location Access: Active" else "Enable Location Access",
                        onClick = onRequestLocationPermission,
                    )
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    ProfileActionRow(
                        icon = Icons.Rounded.NotificationsActive,
                        title = if (notificationsEnabled) "Assignment Alerts: Active" else "Enable Assignment Alerts",
                        onClick = onOpenNotificationSettings,
                    )
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    ProfileActionRow(
                        icon = Icons.Rounded.SupportAgent,
                        title = "Support",
                        onClick = onCallSupport,
                    )
                }
            }

            // Full-width outlined Log Out button matching mockup
            OutlinedButton(
                onClick = onLogout,
                enabled = !state.isActionBusy,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .height(52.dp)
                    .mfcPressScale(),
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.3.dp, MfcColors.Saffron.copy(alpha = 0.65f)),
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.Logout,
                    contentDescription = null,
                    tint = MfcColors.SaffronDeep,
                    modifier = Modifier.size(19.dp),
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "Log Out",
                    color = MfcColors.SaffronDeep,
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp,
                )
            }

            Text(
                text = "MFC Rider · Version ${BuildConfig.VERSION_NAME}",
                fontSize = 11.5.sp,
                color = MfcColors.Muted,
                modifier = Modifier
                    .align(Alignment.CenterHorizontally)
                    .padding(top = 2.dp),
            )
        }
    }
}

@Composable
private fun SectionCardHeader(
    icon: ImageVector,
    title: String,
    subtitle: String? = null,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(
            modifier = Modifier
                .size(34.dp)
                .clip(CircleShape)
                .background(MfcColors.SaffronTint),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MfcColors.Saffron,
                modifier = Modifier.size(18.dp),
            )
        }
        Column {
            Text(
                text = title,
                fontSize = 15.5.sp,
                fontWeight = FontWeight.Bold,
                color = MfcColors.Espresso,
            )
            if (!subtitle.isNullOrBlank()) {
                Text(
                    text = subtitle,
                    fontSize = 11.5.sp,
                    color = MfcColors.Muted,
                )
            }
        }
    }
}

@Composable
private fun KeyValueDetailRow(
    icon: ImageVector,
    label: String,
    value: String,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = MfcColors.Muted,
            modifier = Modifier.size(17.dp),
        )
        Text(
            text = label,
            fontSize = 13.sp,
            color = MfcColors.Muted,
        )
        Spacer(Modifier.width(8.dp))
        Text(
            text = value,
            fontSize = 13.5.sp,
            fontWeight = FontWeight.SemiBold,
            color = MfcColors.Espresso,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
            textAlign = androidx.compose.ui.text.style.TextAlign.End,
        )
    }
}

@Composable
private fun AccountStatusLine(
    label: String,
    active: Boolean,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(
            imageVector = Icons.Rounded.CheckCircle,
            contentDescription = null,
            tint = if (active) MfcColors.OnlineGreen else MfcColors.OfflineGray,
            modifier = Modifier.size(18.dp),
        )
        Text(
            text = label,
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium,
            color = MfcColors.Espresso,
        )
    }
}

@Composable
private fun ProfileActionRow(
    icon: ImageVector,
    title: String,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .mfcPressScale(0.985f)
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, contentDescription = null, tint = MfcColors.Espresso)
        Spacer(Modifier.width(14.dp))
        Text(
            text = title,
            fontSize = 14.5.sp,
            fontWeight = FontWeight.SemiBold,
            color = MfcColors.Espresso,
            modifier = Modifier.weight(1f),
        )
        Icon(Icons.Rounded.ChevronRight, contentDescription = null, tint = MfcColors.Muted)
    }
}
