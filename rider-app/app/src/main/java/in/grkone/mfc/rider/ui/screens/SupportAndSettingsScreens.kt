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
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.automirrored.rounded.MenuBook
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material.icons.rounded.SupportAgent
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.BuildConfig
import `in`.grkone.mfc.rider.data.RiderIssueReport
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors
import `in`.grkone.mfc.rider.ui.theme.MfcRiderThemeMode

@Composable
fun HelpSupportScreen(
    supportPhone: String,
    issues: List<RiderIssueReport>,
    onBack: () -> Unit,
    onCallSupport: () -> Unit,
    onOpenReportIssue: () -> Unit,
) {
    var showGuidelines by rememberSaveable { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxSize()) {
        ScreenHeaderBar(title = "Help & Support", onBack = onBack)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = MfcColors.Card,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
            ) {
                Column {
                    MenuLinkRow(Icons.AutoMirrored.Rounded.MenuBook, "Rider Guidelines", "Pickup, COD & OTP handover rules") {
                        showGuidelines = true
                    }
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    MenuLinkRow(
                        Icons.Rounded.SupportAgent,
                        "Call Branch Support",
                        if (supportPhone.isNotBlank()) supportPhone else "No branch phone listed",
                        onClick = onCallSupport,
                    )
                }
            }

            if (issues.isNotEmpty()) {
                Text(
                    text = "Recent Issue Reports",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = MfcColors.Muted,
                    modifier = Modifier.padding(start = 4.dp),
                )
                issues.take(5).forEach { issue ->
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        color = MfcColors.Card,
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, MfcColors.BorderWarm),
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(
                                    text = issue.category.replaceFirstChar { it.uppercase() },
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MfcColors.Espresso,
                                )
                                Text(
                                    text = issue.status.replaceFirstChar { it.uppercase() },
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (issue.status == "resolved") MfcColors.OnlineGreen else MfcColors.SaffronDeep,
                                )
                            }
                            Text(issue.description, fontSize = 12.5.sp, color = MfcColors.Ink)
                        }
                    }
                }
            }
        }
    }

    if (showGuidelines) {
        AlertDialog(
            onDismissRequest = { showGuidelines = false },
            containerColor = MfcColors.Card,
            title = { Text("MFC Rider Guidelines", fontWeight = FontWeight.Bold, color = MfcColors.Espresso) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("1. Verify item count at the branch before tapping Start Pickup.", fontSize = 13.sp, color = MfcColors.Ink)
                    Text("2. Keep location access enabled during active deliveries.", fontSize = 13.sp, color = MfcColors.Ink)
                    Text("3. Collect the exact COD amount before confirming OTP handover.", fontSize = 13.sp, color = MfcColors.Ink)
                    Text("4. Ask the customer for the 6-digit OTP only after handing over the order.", fontSize = 13.sp, color = MfcColors.Ink)
                    Text("5. Submit collected COD cash at your branch at end of shift.", fontSize = 13.sp, color = MfcColors.Ink)
                }
            },
            confirmButton = {
                TextButton(onClick = { showGuidelines = false }) {
                    Text("Got it", color = MfcColors.Saffron, fontWeight = FontWeight.Bold)
                }
            },
        )
    }
}

@Composable
fun ReportIssueScreen(
    activeBranches: List<String>,
    isBusy: Boolean,
    isOnline: Boolean,
    onBack: () -> Unit,
    onSubmit: (category: String, description: String, branchId: String?, orderId: String?) -> Unit,
) {
    var category by rememberSaveable { mutableStateOf("delivery") }
    var orderId by rememberSaveable { mutableStateOf("") }
    var description by rememberSaveable { mutableStateOf("") }
    val categories = listOf("delivery", "payment", "app", "branch", "other")

    Column(modifier = Modifier.fillMaxSize()) {
        ScreenHeaderBar(title = "Report an Issue", onBack = onBack)

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text("Category", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = MfcColors.Ink)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                categories.forEach { cat ->
                    val selected = category == cat
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(34.dp)
                            .clip(RoundedCornerShape(999.dp))
                            .background(if (selected) MfcColors.Saffron else MfcColors.Card)
                            .clickable { category = cat },
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = cat.replaceFirstChar { it.uppercase() },
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (selected) Color.White else MfcColors.Ink,
                        )
                    }
                }
            }

            OutlinedTextField(
                value = orderId,
                onValueChange = { orderId = it },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                label = { Text("Order ID (optional)") },
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = MfcColors.Saffron,
                    unfocusedBorderColor = MfcColors.BorderWarm,
                    focusedContainerColor = MfcColors.Card,
                    unfocusedContainerColor = MfcColors.Card,
                    focusedTextColor = MfcColors.Espresso,
                    unfocusedTextColor = MfcColors.Espresso,
                ),
            )

            OutlinedTextField(
                value = description,
                onValueChange = { if (it.length <= 1000) description = it },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(140.dp),
                shape = RoundedCornerShape(14.dp),
                label = { Text("Describe the issue") },
                placeholder = { Text("Share what happened so the branch can help quickly.", color = MfcColors.Muted) },
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = MfcColors.Saffron,
                    unfocusedBorderColor = MfcColors.BorderWarm,
                    focusedContainerColor = MfcColors.Card,
                    unfocusedContainerColor = MfcColors.Card,
                    focusedTextColor = MfcColors.Espresso,
                    unfocusedTextColor = MfcColors.Espresso,
                ),
            )
        }

        Surface(modifier = Modifier.fillMaxWidth(), color = MfcColors.Card, shadowElevation = 8.dp) {
            Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 14.dp)) {
                Button(
                    onClick = {
                        onSubmit(
                            category,
                            description,
                            activeBranches.firstOrNull(),
                            orderId.trim().takeIf { it.isNotBlank() },
                        )
                    },
                    enabled = description.trim().length >= 5 && !isBusy && isOnline,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(52.dp)
                        .mfcPressScale(),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MfcColors.Saffron,
                        contentColor = Color.White,
                    ),
                ) {
                    if (isBusy) {
                        CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                    } else {
                        Text("Submit Issue", fontSize = 15.5.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
fun PreferencesScreen(
    notificationsEnabled: Boolean,
    locationEnabled: Boolean,
    themeMode: MfcRiderThemeMode,
    onBack: () -> Unit,
    onOpenNotificationSettings: () -> Unit,
    onRequestLocationPermission: () -> Unit,
    onSelectTheme: (MfcRiderThemeMode) -> Unit,
) {
    Column(modifier = Modifier.fillMaxSize()) {
        ScreenHeaderBar(title = "App Preferences", onBack = onBack)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            // Single Theme / Appearance Picker (moved under App Preferences only)
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = MfcColors.Card,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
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
                                text = "Appearance",
                                fontSize = 15.sp,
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
                            val selected = themeMode == mode
                            val borderColor by animateColorAsState(
                                targetValue = if (selected) MfcColors.Saffron else MfcColors.BorderWarm,
                                animationSpec = tween(220),
                                label = "pref_theme_border_${mode.id}",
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

            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = MfcColors.Card,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
            ) {
                Column {
                    MenuLinkRow(
                        Icons.Rounded.NotificationsActive,
                        "Notifications",
                        if (notificationsEnabled) "Enabled" else "Tap to enable",
                        onClick = onOpenNotificationSettings,
                    )
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    MenuLinkRow(
                        Icons.Rounded.LocationOn,
                        "Location Access",
                        if (locationEnabled) "While Using the App" else "Tap to allow",
                        onClick = onRequestLocationPermission,
                    )
                }
            }
        }
    }
}

@Composable
fun SettingsScreen(
    isCheckingUpdate: Boolean = false,
    isBusy: Boolean = false,
    isOnline: Boolean = true,
    onBack: () -> Unit,
    onOpenHelp: () -> Unit,
    onOpenReportIssue: () -> Unit,
    onCheckForUpdate: () -> Unit = {},
    onChangePassword: (currentPassword: String, newPassword: String, onDone: (Boolean) -> Unit) -> Unit = { _, _, _ -> },
    onLogout: () -> Unit,
) {
    var showChangePasswordDialog by rememberSaveable { mutableStateOf(false) }
    var currentPassword by rememberSaveable { mutableStateOf("") }
    var newPassword by rememberSaveable { mutableStateOf("") }
    var confirmPassword by rememberSaveable { mutableStateOf("") }
    var passwordError by rememberSaveable { mutableStateOf("") }

    Column(modifier = Modifier.fillMaxSize()) {
        ScreenHeaderBar(title = "Settings", onBack = onBack)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = MfcColors.Card,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, MfcColors.BorderWarm),
            ) {
                Column {
                    MenuLinkRow(Icons.Rounded.Lock, "Change Password", "Update your account password") {
                        currentPassword = ""
                        newPassword = ""
                        confirmPassword = ""
                        passwordError = ""
                        showChangePasswordDialog = true
                    }
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    MenuLinkRow(Icons.Rounded.SupportAgent, "Help & Support", "Guidelines & branch contact", onClick = onOpenHelp)
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    MenuLinkRow(Icons.Rounded.Description, "Report an Issue", "Delivery, payment, or app problem", onClick = onOpenReportIssue)
                    HorizontalDivider(color = MfcColors.DividerWarm)
                    MenuLinkRow(
                        Icons.Rounded.Info,
                        "Check for Updates",
                        if (isCheckingUpdate) "Checking…" else "Version ${BuildConfig.VERSION_NAME}",
                        onClick = onCheckForUpdate,
                    )
                }
            }

            OutlinedButton(
                onClick = onLogout,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp)
                    .mfcPressScale(),
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.3.dp, MfcColors.Saffron.copy(alpha = 0.65f)),
            ) {
                Icon(Icons.AutoMirrored.Rounded.Logout, contentDescription = null, tint = MfcColors.SaffronDeep, modifier = Modifier.size(19.dp))
                Spacer(Modifier.width(8.dp))
                Text("Log Out", color = MfcColors.SaffronDeep, fontWeight = FontWeight.Bold, fontSize = 15.sp)
            }
        }
    }

    if (showChangePasswordDialog) {
        AlertDialog(
            onDismissRequest = { if (!isBusy) showChangePasswordDialog = false },
            containerColor = MfcColors.Card,
            shape = RoundedCornerShape(20.dp),
            title = {
                Text(
                    text = "Change Password",
                    fontWeight = FontWeight.Bold,
                    color = MfcColors.Espresso,
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (passwordError.isNotBlank()) {
                        Text(
                            text = passwordError,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = MfcColors.Danger,
                        )
                    }
                    OutlinedTextField(
                        value = currentPassword,
                        onValueChange = { currentPassword = it; passwordError = "" },
                        label = { Text("Current Password") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = MfcColors.Saffron,
                            unfocusedBorderColor = MfcColors.BorderWarm,
                            focusedContainerColor = MfcColors.InputBg,
                            unfocusedContainerColor = MfcColors.InputBg,
                            focusedTextColor = MfcColors.Espresso,
                            unfocusedTextColor = MfcColors.Espresso,
                        ),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = newPassword,
                        onValueChange = { newPassword = it; passwordError = "" },
                        label = { Text("New Password (min 8 chars)") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = MfcColors.Saffron,
                            unfocusedBorderColor = MfcColors.BorderWarm,
                            focusedContainerColor = MfcColors.InputBg,
                            unfocusedContainerColor = MfcColors.InputBg,
                            focusedTextColor = MfcColors.Espresso,
                            unfocusedTextColor = MfcColors.Espresso,
                        ),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = confirmPassword,
                        onValueChange = { confirmPassword = it; passwordError = "" },
                        label = { Text("Confirm New Password") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = MfcColors.Saffron,
                            unfocusedBorderColor = MfcColors.BorderWarm,
                            focusedContainerColor = MfcColors.InputBg,
                            unfocusedContainerColor = MfcColors.InputBg,
                            focusedTextColor = MfcColors.Espresso,
                            unfocusedTextColor = MfcColors.Espresso,
                        ),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        when {
                            currentPassword.isEmpty() -> passwordError = "Enter your current password."
                            newPassword.length < 8 -> passwordError = "New password must be at least 8 characters."
                            newPassword != confirmPassword -> passwordError = "Passwords do not match."
                            newPassword == currentPassword -> passwordError = "Choose a different password."
                            else -> {
                                onChangePassword(currentPassword, newPassword) { ok ->
                                    if (ok) {
                                        currentPassword = ""
                                        newPassword = ""
                                        confirmPassword = ""
                                        showChangePasswordDialog = false
                                    }
                                }
                            }
                        }
                    },
                    enabled = !isBusy && isOnline,
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MfcColors.Saffron,
                        contentColor = Color.White,
                    ),
                ) {
                    Text(if (isBusy) "Updating…" else "Update", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { showChangePasswordDialog = false },
                    enabled = !isBusy,
                ) {
                    Text("Cancel", color = MfcColors.Muted, fontWeight = FontWeight.SemiBold)
                }
            },
        )
    }
}

@Composable
private fun ScreenHeaderBar(title: String, onBack: () -> Unit) {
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
            text = title,
            fontWeight = FontWeight.Bold,
            fontSize = 19.sp,
            color = MfcColors.Espresso,
            modifier = Modifier.align(Alignment.Center),
        )
    }
}

@Composable
private fun MenuLinkRow(
    icon: ImageVector,
    title: String,
    subtitle: String?,
    showChevron: Boolean = true,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(icon, contentDescription = null, tint = MfcColors.Saffron, modifier = Modifier.size(21.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(title, fontSize = 14.5.sp, fontWeight = FontWeight.SemiBold, color = MfcColors.Espresso)
            if (!subtitle.isNullOrBlank()) {
                Text(subtitle, fontSize = 12.sp, color = MfcColors.Muted)
            }
        }
        if (showChevron) {
            Icon(Icons.Rounded.ChevronRight, contentDescription = null, tint = MfcColors.Muted)
        }
    }
}
