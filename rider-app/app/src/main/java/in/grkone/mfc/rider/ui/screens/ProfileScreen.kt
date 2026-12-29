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
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Logout
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.SupportAgent
import androidx.compose.material.icons.rounded.Verified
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.initials
import `in`.grkone.mfc.rider.ui.OrderFilter
import `in`.grkone.mfc.rider.ui.RiderUiState
import `in`.grkone.mfc.rider.ui.components.AnimatedPulseDot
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
    onOpenNotificationSettings: () -> Unit,
    onRequestLocationPermission: () -> Unit = {},
    onCallSupport: () -> Unit,
    onLogout: () -> Unit,
) {
    val rider = state.rider ?: return

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(
                onClick = onBack,
                modifier = Modifier.mfcPressScale(0.88f),
            ) {
                Icon(Icons.Rounded.ArrowBack, contentDescription = "Back", tint = MfcColors.Espresso)
            }
            Text(
                text = "My Profile",
                fontWeight = FontWeight.Bold,
                fontSize = 20.sp,
                color = MfcColors.Espresso,
            )
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            // Identity Header
            Row(
                modifier = Modifier.mfcEntrance(offsetYDp = 12f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(72.dp)
                        .clip(CircleShape)
                        .background(MfcColors.SaffronTint)
                        .border(2.dp, MfcColors.Saffron.copy(alpha = 0.45f), CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = rider.initials(),
                        fontSize = 26.sp,
                        fontWeight = FontWeight.Bold,
                        color = MfcColors.SaffronDeep,
                    )
                }
                Column {
                    Text(
                        text = rider.name,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = MfcColors.Espresso,
                    )
                    Spacer(Modifier.height(5.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .background(if (rider.available) MfcColors.OnlineGreenBg else MfcColors.OfflineBg)
                            .padding(horizontal = 10.dp, vertical = 3.dp),
                    ) {
                        AnimatedPulseDot(
                            color = if (rider.available) MfcColors.OnlineGreen else MfcColors.OfflineGray,
                            size = 6.dp,
                            active = rider.available && state.isOnline,
                        )
                        Text(
                            text = if (rider.available) "Online" else "Offline",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (rider.available) MfcColors.OnlineGreen else MfcColors.OfflineGray,
                        )
                    }
                }
            }

            // 3-Theme Appearance Picker (saved locally on device)
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .mfcEntrance(delayMs = 60, offsetYDp = 14f),
                color = MfcColors.Card,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                shadowElevation = 2.dp,
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Palette,
                            contentDescription = null,
                            tint = MfcColors.Saffron,
                            modifier = Modifier.size(20.dp),
                        )
                        Column {
                            Text(
                                text = "App Theme",
                                fontSize = 14.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = MfcColors.Espresso,
                            )
                            Text(
                                text = "Choose your preferred riding display",
                                fontSize = 12.sp,
                                color = MfcColors.Muted,
                            )
                        }
                    }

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

            // Rider Details & Menu Card
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .mfcEntrance(delayMs = 120, offsetYDp = 14f),
                color = MfcColors.Card,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
                shadowElevation = 2.dp,
            ) {
                Column {
                    ProfileInfoRow(
                        icon = Icons.Rounded.Person,
                        title = "Rider Details",
                        subtitle = "${rider.email} · ${rider.phone}",
                    )
                    if (state.activeBranches.isNotEmpty()) {
                        HorizontalDivider(color = MfcColors.DividerWarm)
                        ProfileInfoRow(
                            icon = Icons.Rounded.Verified,
                            title = "Assigned Branch",
                            subtitle = state.activeBranches.joinToString(", "),
                        )
                    }
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    ProfileActionRow(
                        icon = Icons.Rounded.History,
                        title = "Order History",
                        onClick = { onOpenOrders(OrderFilter.COMPLETED) },
                    )
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 12.dp),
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

            OutlinedButton(
                onClick = onLogout,
                enabled = !state.isActionBusy,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
                    .mfcPressScale(),
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.3.dp, MfcColors.DangerBorder),
            ) {
                Icon(Icons.Rounded.Logout, contentDescription = null, tint = MfcColors.Danger)
                Spacer(Modifier.width(8.dp))
                Text("Log Out", color = MfcColors.Danger, fontWeight = FontWeight.Bold, fontSize = 15.sp)
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}

@Composable
private fun ProfileInfoRow(
    icon: ImageVector,
    title: String,
    subtitle: String,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, contentDescription = null, tint = MfcColors.Espresso)
        Spacer(Modifier.width(14.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(title, fontSize = 14.5.sp, fontWeight = FontWeight.SemiBold, color = MfcColors.Espresso)
            Text(subtitle, fontSize = 12.sp, color = MfcColors.Muted)
        }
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
            .padding(horizontal = 16.dp, vertical = 15.dp),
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
